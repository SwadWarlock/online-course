import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { splitSale, walletSaleEntries } from '../billing/sale-split.js';
import { saleTerms } from '../billing/sale-terms.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { M } from '../common/messages.js';

const fmt = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Hamyon: balans va balansdan kurs sotib olish. */
@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifier: TelegramNotifier,
  ) {}

  balance(userId: string): Promise<bigint> {
    return this.ledger.walletBalance(userId);
  }

  /**
   * Kursni hamyondagi balansdan sotib olish. Hammasi bitta tranzaksiyada: balans tekshiruvi,
   * buyurtma (darhol PAID), yozilish va jurnal. Foydalanuvchi hamyoni qatori bloklanadi,
   * shuning uchun parallel so'rovlar bir xil balansni ikki marta sarflay olmaydi.
   * Mablag' yetmasa 402 va yetmayotgan summa qaytadi.
   */
  async purchase(studentId: string, input: { courseId: string; ref?: string }) {
    const course = await this.prisma.course.findFirst({
      where: { id: input.courseId, status: 'PUBLISHED' },
      include: { teacher: true },
    });
    if (!course) throw new NotFoundException(M.kursTopilmadi);
    if (course.teacherId === studentId) throw new BadRequestException(M.ozKursingizniSotibOlaOlmaysiz);

    const enrolled = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: studentId, courseId: course.id } },
    });
    if (enrolled) throw new ConflictException(M.buKursAllaqachonSizdaBor);

    // Komissiya sotuv paytida qotiriladi; to'lov tizimi yo'q, shuning uchun uning komissiyasi 0
    const terms = saleTerms(course.teacher, input.ref);
    const split = splitSale(course.price, terms.bps, 0);

    await this.ledger.ensureWalletAccount(studentId);
    await this.ledger.ensureTeacherAccount(course.teacherId);

    let order;
    try {
      order = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ledger_accounts WHERE "userId" = ${studentId}::uuid FOR UPDATE`;
        const balance = await this.ledger.walletBalance(studentId, tx);
        if (balance < course.price) {
          const missing = course.price - balance;
          throw new HttpException(
            {
              statusCode: 402,
              message: `Hisobingizda mablag' yetarli emas. Yetmayotgan summa: ${fmt(missing)} so'm`,
              balance: Number(balance),
              price: Number(course.price),
              missing: Number(missing),
            },
            402,
          );
        }

        const created = await tx.order.create({
          data: {
            studentId,
            courseId: course.id,
            amount: course.price,
            provider: 'BALANCE',
            source: terms.source,
            commissionBps: terms.bps,
            status: 'PAID',
            paidAt: new Date(),
          },
        });
        await tx.enrollment.create({ data: { userId: studentId, courseId: course.id, orderId: created.id } });
        await this.ledger.post(tx, {
          type: 'SALE',
          orderId: created.id,
          teacherId: course.teacherId,
          walletUserId: studentId,
          description: `Sotuv (hamyon): ${course.title}`,
          lines: walletSaleEntries(split),
        });
        return created;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException(M.buKursAllaqachonSizdaBor);
      }
      throw err;
    }

    await this.notifier.notifyUser(
      studentId,
      `Kurs ochildi: «${course.title}» (${fmt(course.price)} so'm hamyondan yechildi). O'qishni boshlashingiz mumkin.`,
    );
    await this.notifier.notifyUser(
      course.teacherId,
      `Yangi sotuv: «${course.title}». Sizning ulushingiz: ${fmt(split.teacherShare)} so'm.`,
    );
    return order;
  }
}

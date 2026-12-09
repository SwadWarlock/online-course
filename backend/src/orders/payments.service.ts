import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type PaymentProvider } from '../generated/prisma/client.js';
import { saleEntries, splitSale } from '../billing/sale-split.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { M } from '../common/messages.js';

export interface SettleInput {
  orderId: string;
  provider: PaymentProvider;
  /** To'lov tizimidagi tranzaksiya ID: takroriy chaqiruvlarni aniqlash uchun */
  providerTxnId: string;
  /** To'lov tizimi tasdiqlagan summa, so'm */
  amount: bigint;
}

const fmt = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * To'lovni yakunlash va qaytarish. Bu yerda pul oqimi hisoblanadi, shuning uchun:
 *  - hamma narsa bitta DB tranzaksiyasida (buyurtma + yozilish + jurnal)
 *  - takroriy/parallel chaqiruv bir marta ta'sir qiladi (holat PENDING bo'lsagina o'zgaradi)
 *  - summa buyurtmadagi bilan mos kelmasa rad etiladi
 */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifier: TelegramNotifier,
  ) {}

  async settle(input: SettleInput) {
    const order = await this.prisma.order.findUnique({
      where: { id: input.orderId },
      include: { course: { select: { teacherId: true, title: true } } },
    });
    if (!order) throw new NotFoundException(M.buyurtmaTopilmadi);
    if (order.provider !== input.provider) {
      throw new ConflictException(M.tolovUsuliBuyurtmagaMosEmas);
    }
    if (order.status === 'PAID') return this.alreadyPaid(order.providerTxnId, input);
    if (order.status !== 'PENDING') {
      throw new ConflictException(`Buyurtma holati ${order.status}: to‘lab bo‘lmaydi`);
    }
    if (order.amount !== input.amount) {
      throw new BadRequestException(M.tolovSummasiBuyurtmaSummasigaMos);
    }

    await this.ledger.ensureTeacherAccount(order.course.teacherId);

    let applied: boolean;
    try {
      applied = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id: order.id, status: 'PENDING' },
          data: { status: 'PAID', paidAt: new Date(), providerTxnId: input.providerTxnId },
        });
        if (changed.count === 0) return false; // parallel chaqiruv allaqachon yakunlagan

        await tx.enrollment.upsert({
          where: { userId_courseId: { userId: order.studentId, courseId: order.courseId } },
          create: { userId: order.studentId, courseId: order.courseId, orderId: order.id },
          update: {},
        });

        const split = splitSale(order.amount, order.commissionBps);
        await this.ledger.post(tx, {
          type: 'SALE',
          orderId: order.id,
          teacherId: order.course.teacherId,
          description: `Sotuv: ${order.course.title}`,
          lines: saleEntries(split),
        });
        return true;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        // (provider, providerTxnId) boshqa buyurtmada ishlatilgan
        throw new ConflictException(M.buTranzaksiyaIdAllaqachonIshlatilgan);
      }
      throw err;
    }

    if (!applied) {
      const fresh = await this.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      return this.alreadyPaid(fresh.providerTxnId, input);
    }

    const split = splitSale(order.amount, order.commissionBps);
    await this.notifier.notifyUser(
      order.studentId,
      `To'lov qabul qilindi: «${order.course.title}» (${fmt(order.amount)} so'm). Kurs ochildi, o'qishni boshlashingiz mumkin.`,
    );
    await this.notifier.notifyUser(
      order.course.teacherId,
      `Yangi sotuv: «${order.course.title}». Sizning ulushingiz: ${fmt(split.teacherShare)} so'm.`,
    );
    return { orderId: order.id, status: 'PAID' as const, duplicate: false };
  }

  /** Takroriy chaqiruv: xuddi shu tranzaksiya bo'lsa muvaffaqiyat, boshqasi bo'lsa ziddiyat. */
  private alreadyPaid(storedTxnId: string | null, input: SettleInput) {
    if (storedTxnId !== input.providerTxnId) {
      throw new ConflictException(M.buyurtmaBoshqaTranzaksiyaBilanAllaqachon);
    }
    return { orderId: input.orderId, status: 'PAID' as const, duplicate: true };
  }

  /**
   * To'langan buyurtmani qaytarish: holat REFUNDED, jurnalga teskari yozuvlar, o'quvchi huquqi olinadi.
   * Pulni to'lov tizimi orqali qaytarish alohida (qo'lda yoki API bilan) bajariladi.
   */
  async refund(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { course: { select: { teacherId: true, title: true } } },
    });
    if (!order) throw new NotFoundException(M.buyurtmaTopilmadi);

    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: 'PAID' },
        data: { status: 'REFUNDED' },
      });
      if (changed.count === 0) {
        throw new ConflictException(`Buyurtma holati ${order.status}: qaytarib bo‘lmaydi`);
      }

      const sale = await tx.ledgerTransaction.findFirst({
        where: { orderId, type: 'SALE' },
        include: { entries: true },
      });
      if (!sale) throw new Error(`Buyurtma ${orderId} uchun SALE jurnali topilmadi`);

      await tx.ledgerTransaction.create({
        data: {
          type: 'REFUND',
          orderId,
          description: `Qaytarish: ${order.course.title}`,
          entries: {
            create: sale.entries.map((e) => ({ accountId: e.accountId, amount: -e.amount })),
          },
        },
      });
      await tx.enrollment.deleteMany({ where: { orderId } });
    });

    await this.notifier.notifyUser(
      order.studentId,
      order.provider === 'BALANCE'
        ? `«${order.course.title}» uchun to'lov hamyoningizga qaytarildi (${fmt(order.amount)} so'm). Kursga kirish yopildi.`
        : `«${order.course.title}» uchun to'lovingiz qaytarildi. Kursga kirish yopildi.`,
    );
    return { orderId, status: 'REFUNDED' as const };
  }
}

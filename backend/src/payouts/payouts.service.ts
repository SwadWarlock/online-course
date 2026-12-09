import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PayoutStatus, Prisma } from '../generated/prisma/client.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { BalanceService } from './balance.service.js';
import { M } from '../common/messages.js';

type Tx = Prisma.TransactionClient;
const fmt = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly balances: BalanceService,
    private readonly notifier: TelegramNotifier,
  ) {}

  /** Ustoz yechish so'raydi. Summa yechish mumkin bo'lgan qoldiqdan oshmasligi kerak. */
  async request(teacherId: string, input: { amount: number; destination: string }) {
    const amount = BigInt(input.amount);
    if (amount < this.balances.minPayout) {
      throw new BadRequestException(`Eng kam yechish summasi: ${fmt(this.balances.minPayout)} so'm`);
    }

    await this.ledger.ensureTeacherAccount(teacherId);
    const payout = await this.prisma.$transaction(async (tx) => {
      // Bir ustozning parallel so'rovlari ketma-ket bajariladi, aks holda ikkalasi ham o'tib ketadi
      await this.lockTeacher(tx, teacherId);
      const snap = await this.balances.snapshot(tx, teacherId);
      if (amount > snap.available) {
        throw new BadRequestException(
          `Yechish mumkin bo'lgan summa: ${fmt(snap.available)} so'm (ushlab turilgan: ${fmt(snap.onHold)}, band: ${fmt(snap.reserved)})`,
        );
      }
      return tx.payout.create({
        data: { teacherId, amount, destination: input.destination },
      });
    });
    return this.view(payout);
  }

  async listMine(teacherId: string) {
    const rows = await this.prisma.payout.findMany({
      where: { teacherId },
      orderBy: { requestedAt: 'desc' },
      take: 100,
    });
    return rows.map((p) => this.view(p));
  }

  // ───────── Admin ─────────

  async listForAdmin(status: PayoutStatus, limit: number) {
    const rows = await this.prisma.payout.findMany({
      where: { status },
      orderBy: { requestedAt: 'asc' },
      take: limit,
      include: { teacher: { include: { user: { select: { name: true, phone: true } } } } },
    });
    return rows.map((p) => ({
      ...this.view(p),
      destination: p.destination,
      teacher: { id: p.teacherId, name: p.teacher.user.name, phone: p.teacher.user.phone },
    }));
  }

  /** Admin pulni qo'lda o'tkazgach "to'landi" deb belgilaydi: ledgerga yoziladi. */
  async markPaid(adminId: string, payoutId: string, externalRef?: string) {
    const payout = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!payout) throw new NotFoundException(M.sorovTopilmadi);

    await this.ledger.ensureTeacherAccount(payout.teacherId);
    await this.prisma.$transaction(async (tx) => {
      await this.lockTeacher(tx, payout.teacherId);

      const changed = await tx.payout.updateMany({
        where: { id: payoutId, status: 'REQUESTED' },
        data: { status: 'PAID', processedAt: new Date(), processedById: adminId, externalRef },
      });
      if (changed.count === 0) {
        throw new ConflictException(M.sorovAllaqachonKoribChiqilgan);
      }

      // So'rovdan keyin qaytarishlar qoldiqni kamaytirgan bo'lishi mumkin
      const balance = await this.ledger.teacherBalance(payout.teacherId, tx);
      if (balance < payout.amount) {
        throw new ConflictException(
          `Ustoz qoldig'i yetarli emas (${fmt(balance)} so'm): qaytarishlar sabab bo'lishi mumkin. So'rovni rad eting.`,
        );
      }

      await this.ledger.post(tx, {
        type: 'PAYOUT',
        payoutId,
        teacherId: payout.teacherId,
        description: `Yechish: ${fmt(payout.amount)} so'm`,
        lines: [
          { account: 'TEACHER_BALANCE', amount: payout.amount }, // majburiyat kamayadi (debet)
          { account: 'PAYOUT_CLEARING', amount: -payout.amount }, // pul chiqdi (kredit)
        ],
      });
    });

    await this.notifier.notifyUser(
      payout.teacherId,
      `Pul o'tkazildi: ${fmt(payout.amount)} so'm.${externalRef ? `\nTo'lov raqami: ${externalRef}` : ''}`,
    );
    return { id: payoutId, status: 'PAID' as const };
  }

  async reject(adminId: string, payoutId: string, reason: string) {
    const payout = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!payout) throw new NotFoundException(M.sorovTopilmadi);

    const changed = await this.prisma.payout.updateMany({
      where: { id: payoutId, status: 'REQUESTED' },
      data: {
        status: 'REJECTED',
        rejectionReason: reason,
        processedAt: new Date(),
        processedById: adminId,
      },
    });
    if (changed.count === 0) throw new ConflictException(M.sorovAllaqachonKoribChiqilgan);

    await this.notifier.notifyUser(
      payout.teacherId,
      `Pul yechish so'rovingiz (${fmt(payout.amount)} so'm) rad etildi.\nSabab: ${reason}`,
    );
    return { id: payoutId, status: 'REJECTED' as const };
  }

  // ───────── Yordamchi ─────────

  /** Ustozning ledger hisobi qatorini bloklaydi (tranzaksiya oxirigacha). */
  private async lockTeacher(tx: Tx, teacherId: string) {
    await tx.$queryRaw`SELECT id FROM ledger_accounts WHERE "teacherId" = ${teacherId}::uuid FOR UPDATE`;
  }

  private view(p: {
    id: string;
    amount: bigint;
    status: PayoutStatus;
    requestedAt: Date;
    processedAt: Date | null;
    rejectionReason: string | null;
    externalRef: string | null;
  }) {
    return {
      id: p.id,
      amount: Number(p.amount),
      status: p.status,
      requestedAt: p.requestedAt,
      processedAt: p.processedAt,
      rejectionReason: p.rejectionReason,
      externalRef: p.externalRef,
    };
  }
}

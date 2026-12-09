import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client.js';
import { splitSale } from '../billing/sale-split.js';
import { LedgerService } from '../ledger/ledger.service.js';

type Db = Prisma.TransactionClient;

export interface BalanceSnapshot {
  /** Ledgerdagi jami qoldiq (qaytarishlar hisobga olingan) */
  balance: bigint;
  /** Hali ushlab turish muddati o'tmagan sotuvlardagi ustoz ulushi */
  onHold: bigint;
  /** So'ralgan, lekin hali to'lanmagan yechishlar */
  reserved: bigint;
  /** Hozir yechib olish mumkin bo'lgan summa */
  available: bigint;
}

/**
 * Yechish mumkin bo'lgan summa = qoldiq − ushlab turilgan − band qilingan.
 * Ushlab turish (hold) muddati sotuvdan keyin qaytarish xavfini yopadi: pul ustozga
 * muddat o'tgandan keyingina beriladi.
 */
@Injectable()
export class BalanceService {
  constructor(
    private readonly config: ConfigService,
    private readonly ledger: LedgerService,
  ) {}

  get holdDays(): number {
    return this.int('PAYOUT_HOLD_DAYS', 14);
  }

  get minPayout(): bigint {
    return BigInt(this.int('PAYOUT_MIN_AMOUNT', 100_000));
  }

  async snapshot(db: Db, teacherId: string, now = new Date()): Promise<BalanceSnapshot> {
    const cutoff = new Date(now.getTime() - this.holdDays * 86_400_000);

    const [balance, recent, reserved] = await Promise.all([
      this.ledger.teacherBalance(teacherId, db),
      db.order.findMany({
        where: { status: 'PAID', paidAt: { gt: cutoff }, course: { teacherId } },
        select: { amount: true, commissionBps: true },
      }),
      db.payout.aggregate({
        where: { teacherId, status: 'REQUESTED' },
        _sum: { amount: true },
      }),
    ]);

    // Ledgerdagi bilan bir xil yaxlitlash: har sotuv alohida hisoblanadi
    const onHold = recent.reduce(
      (s, o) => s + splitSale(o.amount, o.commissionBps).teacherShare,
      0n,
    );
    const reservedSum = reserved._sum.amount ?? 0n;
    const free = balance - onHold - reservedSum;
    return { balance, onHold, reserved: reservedSum, available: free > 0n ? free : 0n };
  }

  private int(key: string, fallback: number): number {
    const n = Number.parseInt(this.config.get<string>(key) ?? '', 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }
}

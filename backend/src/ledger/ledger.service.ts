import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { LedgerTxType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PostingLine } from '../billing/sale-split.js';

type Tx = Prisma.TransactionClient;

const SYSTEM_KINDS = [
  'PLATFORM_REVENUE',
  'PROVIDER_CLEARING',
  'PROVIDER_FEE',
  'PAYOUT_CLEARING',
  'PLATFORM_CASH',
] as const;

function isUniqueViolation(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** Ikki yozuvli jurnal: har tranzaksiyada yozuvlar yig'indisi 0. Musbat = debet, manfiy = kredit. */
@Injectable()
export class LedgerService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    for (const kind of SYSTEM_KINDS) {
      try {
        await this.prisma.ledgerAccount.upsert({
          where: { key: kind },
          create: { type: kind, key: kind },
          update: {},
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err; // parallel ishga tushish: hisob allaqachon bor
      }
    }
  }

  /** Ustoz hisobi (tasdiqlashda yaratiladi; bu yerda yo'q bo'lsa tuzatiladi). Tranzaksiyadan OLDIN chaqiring. */
  async ensureTeacherAccount(teacherId: string) {
    try {
      await this.prisma.ledgerAccount.upsert({
        where: { teacherId },
        create: { type: 'TEACHER_BALANCE', teacherId },
        update: {},
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  /** Foydalanuvchi hamyoni (birinchi to'ldirish yoki xarid paytida yaratiladi). Tranzaksiyadan OLDIN chaqiring. */
  async ensureWalletAccount(userId: string) {
    try {
      await this.prisma.ledgerAccount.upsert({
        where: { userId },
        create: { type: 'USER_WALLET', userId },
        update: {},
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  /**
   * Jurnal tranzaksiyasini yozadi. `lines` yig'indisi 0 bo'lishi shart.
   * TEACHER_BALANCE satri uchun `teacherId`, USER_WALLET satri uchun `walletUserId` kerak.
   */
  async post(
    tx: Tx,
    input: {
      type: LedgerTxType;
      orderId?: string;
      payoutId?: string;
      topUpId?: string;
      subscriptionId?: string;
      teacherId?: string;
      walletUserId?: string;
      description?: string;
      lines: PostingLine[];
    },
  ) {
    const sum = input.lines.reduce((s, l) => s + l.amount, 0n);
    if (sum !== 0n) throw new Error(`Jurnal balanslanmagan: ${sum}`);

    const system = await tx.ledgerAccount.findMany({ where: { key: { in: [...SYSTEM_KINDS] } } });
    const needs = (kind: PostingLine['account']) => input.lines.some((l) => l.account === kind);
    const teacher =
      needs('TEACHER_BALANCE') && input.teacherId
        ? await tx.ledgerAccount.findUnique({ where: { teacherId: input.teacherId } })
        : null;
    const wallet =
      needs('USER_WALLET') && input.walletUserId
        ? await tx.ledgerAccount.findUnique({ where: { userId: input.walletUserId } })
        : null;
    const idOf = (kind: PostingLine['account']): string => {
      const acc =
        kind === 'TEACHER_BALANCE' ? teacher : kind === 'USER_WALLET' ? wallet : system.find((a) => a.key === kind);
      if (!acc) throw new Error(`Ledger hisobi topilmadi: ${kind}`);
      return acc.id;
    };

    return tx.ledgerTransaction.create({
      data: {
        type: input.type,
        orderId: input.orderId,
        payoutId: input.payoutId,
        topUpId: input.topUpId,
        subscriptionId: input.subscriptionId,
        description: input.description,
        entries: {
          create: input.lines.map((l) => ({ accountId: idOf(l.account), amount: l.amount })),
        },
      },
    });
  }

  /** Foydalanuvchi hamyonidagi qoldiq (kredit manfiy saqlangani uchun ishora teskari). Hisob yo'q bo'lsa 0. */
  async walletBalance(userId: string, db: Pick<Tx, 'ledgerEntry'> = this.prisma): Promise<bigint> {
    const agg = await db.ledgerEntry.aggregate({
      where: { account: { userId } },
      _sum: { amount: true },
    });
    return -(agg._sum.amount ?? 0n);
  }

  /** Ustozga to'lanishi kerak bo'lgan qoldiq (kredit manfiy saqlangani uchun ishora teskari). */
  async teacherBalance(
    teacherId: string,
    db: Pick<Tx, 'ledgerEntry'> = this.prisma,
  ): Promise<bigint> {
    const agg = await db.ledgerEntry.aggregate({
      where: { account: { teacherId } },
      _sum: { amount: true },
    });
    return -(agg._sum.amount ?? 0n);
  }
}

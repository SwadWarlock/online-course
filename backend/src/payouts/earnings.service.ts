import { Injectable } from '@nestjs/common';
import { splitSale } from '../billing/sale-split.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BalanceService } from './balance.service.js';

@Injectable()
export class EarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly balances: BalanceService,
  ) {}

  /** Ustozning daromadi: qoldiq jurnaldan, sotuvlar ro'yxati buyurtmalardan. */
  async forTeacher(teacherId: string) {
    await this.ledger.ensureTeacherAccount(teacherId);
    const [snap, salesCount, recent] = await Promise.all([
      this.balances.snapshot(this.prisma, teacherId),
      this.prisma.order.count({ where: { status: 'PAID', course: { teacherId } } }),
      this.prisma.order.findMany({
        where: { status: 'PAID', course: { teacherId } },
        orderBy: { paidAt: 'desc' },
        take: 20,
        include: { course: { select: { title: true } } },
      }),
    ]);

    return {
      balance: Number(snap.balance),
      onHold: Number(snap.onHold),
      reserved: Number(snap.reserved),
      available: Number(snap.available),
      holdDays: this.balances.holdDays,
      minPayout: Number(this.balances.minPayout),
      salesCount,
      recentSales: recent.map((o) => ({
        orderId: o.id,
        course: o.course.title,
        amount: Number(o.amount),
        commissionBps: o.commissionBps,
        yourShare: Number(splitSale(o.amount, o.commissionBps).teacherShare),
        paidAt: o.paidAt,
      })),
    };
  }
}

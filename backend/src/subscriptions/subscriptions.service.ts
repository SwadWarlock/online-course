import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PLANS, type PlanName } from '../billing/plans.js';
import { subscriptionEntries } from '../billing/sale-split.js';
import { effectivePlan } from '../billing/sale-terms.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';

export const PERIOD_DAYS = 30;
const DAY = 86_400_000;
const RANK: Record<PlanName, number> = { START: 0, PRO: 1, BUSINESS: 2 };
const fmt = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Ustoz tariflari (Pro/Business): hamyondagi balansdan 30 kunlik obuna sotib olish. */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifier: TelegramNotifier,
  ) {}

  /** Ommaviy tariflar jadvali */
  plans() {
    return (Object.keys(PLANS) as PlanName[]).map((name) => ({
      plan: name,
      monthlyPrice: Number(PLANS[name].monthlyPrice),
      marketplaceBps: PLANS[name].marketplaceBps,
      teacherLinkBps: PLANS[name].teacherLinkBps,
      periodDays: PERIOD_DAYS,
    }));
  }

  /** Ustozning joriy tarifi (muddati tugagan bo'lsa Start) va oxirgi to'lovlari */
  async current(teacherId: string) {
    const profile = await this.prisma.teacherProfile.findUnique({ where: { userId: teacherId } });
    if (!profile) throw new NotFoundException('Ustoz profili topilmadi');
    const plan = effectivePlan(profile.plan, profile.planUntil);
    const history = await this.prisma.subscription.findMany({
      where: { teacherId },
      orderBy: { startsAt: 'desc' },
      take: 12,
    });
    return {
      plan,
      planUntil: plan === 'START' ? null : profile.planUntil,
      history: history.map((s) => ({
        id: s.id,
        plan: s.plan,
        price: Number(s.price),
        startsAt: s.startsAt,
        endsAt: s.endsAt,
      })),
    };
  }

  /**
   * Tarifni hamyondan sotib olish (yoki uzaytirish).
   *  - joriy tarif bilan bir xil: muddat oxiridan 30 kunga uzayadi;
   *  - yuqoriroq tarif: darhol boshlanadi (joriy tarifning qolgan kunlari qaytarilmaydi);
   *  - pastroq tarif: joriy tarif tugaguncha rad etiladi.
   * Hamyon qatori bloklanadi: parallel so'rovlar bir xil balansni ikki marta sarflay olmaydi.
   */
  async buy(teacherId: string, planName: PlanName) {
    if (planName === 'START') throw new BadRequestException('Start tarifi bepul, sotib olinmaydi');
    const price = PLANS[planName].monthlyPrice;

    const profile = await this.prisma.teacherProfile.findUnique({ where: { userId: teacherId } });
    if (!profile || profile.status !== 'APPROVED') throw new NotFoundException('Ustoz profili topilmadi');
    await this.ledger.ensureWalletAccount(teacherId);

    const sub = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ledger_accounts WHERE "userId" = ${teacherId}::uuid FOR UPDATE`;
      // Joriy holat qulf ichida o'qiladi: ikki parallel so'rov bir-birining natijasini ko'radi
      const fresh = await tx.teacherProfile.findUniqueOrThrow({ where: { userId: teacherId } });
      const now = new Date();
      const active = effectivePlan(fresh.plan, fresh.planUntil, now);
      if (RANK[planName] < RANK[active]) {
        throw new ConflictException('Hozirgi tarifingiz yuqoriroq: u tugagach pastroq tarifni olishingiz mumkin');
      }

      const balance = await this.ledger.walletBalance(teacherId, tx);
      if (balance < price) {
        const missing = price - balance;
        throw new HttpException(
          {
            statusCode: 402,
            message: `Hisobingizda mablag' yetarli emas. Yetmayotgan summa: ${fmt(missing)} so'm`,
            balance: Number(balance),
            price: Number(price),
            missing: Number(missing),
          },
          402,
        );
      }

      const extend = active === planName && fresh.planUntil;
      const startsAt = extend ? fresh.planUntil! : now;
      const endsAt = new Date(startsAt.getTime() + PERIOD_DAYS * DAY);

      // Yuqoriroq tarifga o'tilsa, avvalgi (pastroq) obuna yopiladi
      if (active !== planName && active !== 'START') {
        await tx.subscription.updateMany({
          where: { teacherId, status: 'ACTIVE', endsAt: { gt: now } },
          data: { status: 'CANCELED' },
        });
      }
      const created = await tx.subscription.create({
        data: { teacherId, plan: planName, price, status: 'ACTIVE', startsAt, endsAt },
      });
      await tx.teacherProfile.update({ where: { userId: teacherId }, data: { plan: planName, planUntil: endsAt } });
      await this.ledger.post(tx, {
        type: 'SUBSCRIPTION',
        subscriptionId: created.id,
        walletUserId: teacherId,
        description: `Obuna: ${planName} (${PERIOD_DAYS} kun)`,
        lines: subscriptionEntries(price),
      });
      return created;
    });

    await this.notifier.notifyUser(
      teacherId,
      `Tarif faollashtirildi: ${planName}. Amal qilish muddati: ${sub.endsAt.toLocaleDateString('uz-UZ')} gacha (${fmt(price)} so'm hamyondan yechildi).`,
    );
    return this.current(teacherId);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Davriy tozalash. Ikkala amal ham idempotent (qayta ishga tushsa zarari yo'q),
 * shuning uchun bir nechta nusxa ishlasa ham xavfsiz.
 */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get orderExpiryHours(): number {
    const n = Number.parseInt(this.config.get<string>('ORDER_EXPIRY_HOURS') ?? '', 10);
    return Number.isFinite(n) && n > 0 ? n : 24;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async run() {
    try {
      const orders = await this.expirePendingOrders();
      const challenges = await this.purgeLoginChallenges();
      const subs = await this.expireSubscriptions();
      if (orders || challenges || subs) {
        this.logger.log(`Tozalandi: ${orders} buyurtma muddati tugadi, ${challenges} kirish urinishi o‘chirildi, ${subs} obuna tugadi`);
      }
    } catch (err) {
      this.logger.error(`Tozalash xatosi: ${String(err)}`);
    }
  }

  /**
   * To'lanmagan buyurtmalarni FAILED qiladi. Faqat PENDING o'zgaradi, shuning uchun
   * to'lov bilan bir vaqtda ishlasa ham to'langan buyurtmaga tegmaydi.
   */
  async expirePendingOrders(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.orderExpiryHours * 3_600_000);
    const res = await this.prisma.order.updateMany({
      where: { status: 'PENDING', createdAt: { lt: cutoff } },
      data: { status: 'FAILED' },
    });
    return res.count;
  }

  /** Muddati o'tgan obunalarni EXPIRED qiladi (tarif muddat bo'yicha baribir Start hisoblanadi: bu faqat tarix uchun). */
  async expireSubscriptions(now = new Date()): Promise<number> {
    const res = await this.prisma.subscription.updateMany({
      where: { status: 'ACTIVE', endsAt: { lte: now } },
      data: { status: 'EXPIRED' },
    });
    return res.count;
  }

  /** Muddati o'tganiga 1 kun bo'lgan Telegram kirish urinishlarini o'chiradi. */
  async purgeLoginChallenges(now = new Date()): Promise<number> {
    const res = await this.prisma.loginChallenge.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - 86_400_000) } },
    });
    return res.count;
  }
}

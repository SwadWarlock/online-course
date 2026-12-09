import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramApi } from './telegram-api.service.js';

/** Foydalanuvchiga Telegram bot orqali xabar yuboradi. Xato bo'lsa asosiy jarayonni to'xtatmaydi. */
@Injectable()
export class TelegramNotifier {
  private readonly logger = new Logger(TelegramNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApi,
  ) {}

  async notifyUser(userId: string, text: string): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (user?.telegramId) await this.telegram.sendMessage(user.telegramId, text);
    } catch (err) {
      this.logger.warn(`Xabar yuborilmadi: ${String(err)}`);
    }
  }
}

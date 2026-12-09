import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { TelegramApi } from './telegram-api.service.js';
import { TelegramUpdateHandler } from './telegram-update.handler.js';

/**
 * Long polling: lokal ishlab chiqish uchun qulay (ommaviy URL kerak emas).
 * Production'da webhook'ga o'tish tavsiya etiladi.
 * Token bo'lmasa yoki NODE_ENV=test bo'lsa ishga tushmaydi.
 */
@Injectable()
export class TelegramPoller
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(TelegramPoller.name);
  private abort = new AbortController();

  constructor(
    private readonly api: TelegramApi,
    private readonly handler: TelegramUpdateHandler,
  ) {}

  onApplicationBootstrap() {
    if (!this.api.enabled || process.env.NODE_ENV === 'test') {
      this.logger.warn('Telegram bot o‘chirilgan (TELEGRAM_BOT_TOKEN yo‘q)');
      return;
    }
    if (this.api.webhookEnabled) {
      void this.setWebhook();
      return;
    }
    void this.loop();
  }

  onApplicationShutdown() {
    this.abort.abort();
  }

  /** Webhook rejimi: Telegramga yangilanishlar qayerga yuborilishini aytamiz (har ishga tushishda; idempotent). */
  private async setWebhook() {
    try {
      await this.api.call('setWebhook', {
        url: this.api.webhookUrl,
        secret_token: this.api.webhookSecret,
        allowed_updates: ['message'],
        max_connections: 20,
      });
      this.logger.log('Telegram bot ishga tushdi (webhook)');
    } catch (err) {
      this.logger.error(`Webhook o'rnatilmadi: ${String(err)}`);
    }
  }

  private async loop() {
    const { signal } = this.abort;
    try {
      // Webhook o'rnatilgan bo'lsa getUpdates ishlamaydi
      await this.api.call('deleteWebhook', {}, signal);
    } catch (err) {
      this.logger.error(String(err));
    }
    this.logger.log('Telegram bot ishga tushdi (long polling)');

    let offset = 0;
    while (!signal.aborted) {
      try {
        const updates = await this.api.getUpdates(offset, 30, signal);
        for (const u of updates) {
          offset = u.update_id + 1;
          try {
            await this.handler.handle(u);
          } catch (err) {
            this.logger.error(`Update ${u.update_id}: ${String(err)}`);
          }
        }
      } catch (err) {
        if (signal.aborted) return;
        this.logger.warn(`Polling xatosi: ${String(err)}`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
}

import { Body, Controller, Headers, HttpCode, Logger, NotFoundException, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import { TelegramApi, type TelegramUpdate } from './telegram-api.service.js';
import { TelegramUpdateHandler } from './telegram-update.handler.js';

/**
 * Telegram webhook: Telegram har yangilanishni shu manzilga yuboradi (long polling o'rniga).
 * Haqiqiy Telegramdan kelganini `X-Telegram-Bot-Api-Secret-Token` sarlavhasi tasdiqlaydi
 * (`setWebhook` da berilgan maxfiy kalit). Kalit mos kelmasa yoki webhook sozlanmagan bo'lsa,
 * marshrut mavjud emasdek (404) javob beradi.
 */
@Public()
@SkipThrottle()
@Controller('telegram')
export class TelegramWebhookController {
  private readonly logger = new Logger(TelegramWebhookController.name);

  constructor(
    private readonly api: TelegramApi,
    private readonly handler: TelegramUpdateHandler,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  receive(@Headers('x-telegram-bot-api-secret-token') given: string | undefined, @Body() update: TelegramUpdate) {
    const secret = this.api.webhookSecret;
    if (!this.api.webhookEnabled || !secret || !given) throw new NotFoundException();

    const a = Buffer.from(given);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new NotFoundException();
    if (typeof update?.update_id !== 'number') return { ok: true }; // begona shakl: e'tibor bermaymiz

    // Telegram tez javob kutadi va xato bo'lsa qayta yuboraveradi: ishlov fonda, xatolar logda
    void this.handler.handle(update).catch((err) => this.logger.error(`Update ${update.update_id}: ${String(err)}`));
    return { ok: true };
  }
}

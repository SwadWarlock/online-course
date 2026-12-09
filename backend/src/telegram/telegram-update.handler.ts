import { Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { TelegramUpdate } from './telegram-api.service.js';

/** Telegram yangilanishlarini (updates) tegishli amalga yo'naltiradi. */
@Injectable()
export class TelegramUpdateHandler {
  constructor(private readonly auth: AuthService) {}

  async handle(update: TelegramUpdate): Promise<void> {
    const msg = update.message;
    // Faqat shaxsiy suhbat (guruh/kanal emas)
    if (!msg?.from || msg.chat.type !== 'private') return;

    if (msg.contact) {
      await this.auth.onBotContact(msg.from.id, msg.chat.id, msg.contact);
      return;
    }

    const text = msg.text?.trim() ?? '';
    if (text === '/start' || text.startsWith('/start ')) {
      const token = text.slice('/start'.length).trim() || undefined;
      await this.auth.onBotStart(msg.from.id, msg.chat.id, token);
    }
  }
}

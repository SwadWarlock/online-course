import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TelegramUser {
  id: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  text?: string;
  contact?: { phone_number: string; user_id?: number };
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

/** Telegram Bot API bilan ishlaydigan yupqa qatlam (kutubxonasiz). Testlarda almashtiriladi. */
@Injectable()
export class TelegramApi {
  private readonly logger = new Logger(TelegramApi.name);

  constructor(private readonly config: ConfigService) {}

  get token(): string | undefined {
    return this.config.get<string>('TELEGRAM_BOT_TOKEN') || undefined;
  }

  get botUsername(): string {
    return this.config.get<string>('TELEGRAM_BOT_USERNAME') ?? '';
  }

  get enabled(): boolean {
    return !!this.token;
  }

  /** Webhook rejimi: TELEGRAM_WEBHOOK_URL va kamida 16 belgili TELEGRAM_WEBHOOK_SECRET berilgan bo'lsa */
  get webhookUrl(): string | undefined {
    return this.config.get<string>('TELEGRAM_WEBHOOK_URL') || undefined;
  }

  get webhookSecret(): string | undefined {
    return this.config.get<string>('TELEGRAM_WEBHOOK_SECRET') || undefined;
  }

  get webhookEnabled(): boolean {
    return !!this.webhookUrl && (this.webhookSecret?.length ?? 0) >= 16;
  }

  async call<T>(
    method: string,
    body: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<T> {
    if (!this.token) throw new Error('TELEGRAM_BOT_TOKEN o‘rnatilmagan');
    const res = await fetch(
      `https://api.telegram.org/bot${this.token}/${method}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      },
    );
    const json = (await res.json()) as {
      ok: boolean;
      result: T;
      description?: string;
    };
    if (!json.ok) {
      // Tokenni logga yozmaslik uchun faqat usul nomi va Telegram javobi
      throw new Error(`Telegram ${method}: ${json.description ?? res.status}`);
    }
    return json.result;
  }

  async sendMessage(
    chatId: string | number,
    text: string,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      await this.call('sendMessage', { chat_id: chatId, text, ...extra });
    } catch (err) {
      this.logger.warn(
        `Xabar yuborilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  getUpdates(offset: number, timeoutSec: number, signal: AbortSignal) {
    return this.call<TelegramUpdate[]>(
      'getUpdates',
      { offset, timeout: timeoutSec, allowed_updates: ['message'] },
      signal,
    );
  }
}

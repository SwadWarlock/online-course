import { Module } from '@nestjs/common';
import { TelegramApi } from './telegram-api.service.js';
import { TelegramNotifier } from './telegram-notifier.service.js';

// Handler va poller AuthModule ichida ro'yxatdan o'tadi (handler → AuthService bog'liqligi sababli).
// Bu modul faqat API qatlami va xabar yuborishni beradi.
@Module({
  providers: [TelegramApi, TelegramNotifier],
  exports: [TelegramApi, TelegramNotifier],
})
export class TelegramModule {}

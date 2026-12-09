import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module.js';
import { TopUpsService } from './topups.service.js';
import { AdminTopUpsController, WalletController } from './wallet.controller.js';
import { WalletPolicy } from './wallet.policy.js';
import { WalletService } from './wallet.service.js';

@Module({
  imports: [TelegramModule],
  controllers: [WalletController, AdminTopUpsController],
  providers: [WalletService, TopUpsService, WalletPolicy],
  exports: [WalletService],
})
export class WalletModule {}

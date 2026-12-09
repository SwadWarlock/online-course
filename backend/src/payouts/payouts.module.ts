import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module.js';
import { BalanceService } from './balance.service.js';
import { EarningsService } from './earnings.service.js';
import {
  AdminPayoutsController,
  EarningsController,
  PayoutsController,
} from './payouts.controller.js';
import { PayoutPolicy } from './payouts.policy.js';
import { PayoutsService } from './payouts.service.js';

@Module({
  imports: [TelegramModule],
  controllers: [EarningsController, PayoutsController, AdminPayoutsController],
  providers: [BalanceService, EarningsService, PayoutsService, PayoutPolicy],
})
export class PayoutsModule {}

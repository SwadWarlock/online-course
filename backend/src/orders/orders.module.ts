import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { LearnService } from './learn.service.js';
import {
  AdminOrdersController,
  LearnController,
  MockPaymentController,
  OrdersController,
} from './orders.controller.js';
import { OrderPolicy } from './orders.policy.js';
import { OrdersService } from './orders.service.js';
import { MockGateway, PaymentGateways } from './payment-gateways.js';
import { PaymentsService } from './payments.service.js';

@Module({
  imports: [TelegramModule, WalletModule, CertificatesModule],
  controllers: [
    OrdersController,
    LearnController,
    MockPaymentController,
    AdminOrdersController,
  ],
  providers: [
    OrdersService,
    PaymentsService,
    LearnService,
    OrderPolicy,
    MockGateway,
    PaymentGateways,
  ],
  exports: [PaymentsService, LearnService], // Payme/Click callback'lari PaymentsService'ni, test/fayl darslari LearnService'ni ishlatadi
})
export class OrdersModule {}

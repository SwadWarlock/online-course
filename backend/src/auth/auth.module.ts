import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module.js';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { TelegramModule } from '../telegram/telegram.module.js';
import { TelegramPoller } from '../telegram/telegram-poller.service.js';
import { TelegramUpdateHandler } from '../telegram/telegram-update.handler.js';
import { TelegramWebhookController } from '../telegram/telegram-webhook.controller.js';
import { AuthController } from './auth.controller.js';
import { DevLoginController } from './dev-login.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { MeController } from './me.controller.js';
import { PrismaRefreshTokenStore, RefreshTokenStoreRegistration } from './prisma-refresh-token.store.js';

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: { key: config.getOrThrow<string>('JWT_SECRET'), ttl: '15m' },
      }),
    }),
    TelegramModule,
    CertificatesModule,
  ],
  controllers: [AuthController, MeController, DevLoginController, TelegramWebhookController],
  providers: [
    AuthService,
    JwtAuth,
    TelegramUpdateHandler,
    TelegramPoller,
    // Refresh tokenlar bazada (server qayta ishga tushsa ham sessiyalar saqlanadi)
    PrismaRefreshTokenStore,
    RefreshTokenStoreRegistration,
  ],
  exports: [AuthService],
})
export class AuthModule {}

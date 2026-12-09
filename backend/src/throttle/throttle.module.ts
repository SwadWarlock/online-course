import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

/** THROTTLE_ENABLED=true/false aniq belgilaydi; aytilmasa faqat production'da yoqiladi (lokal testlar bir IP dan ko'p so'rov yuboradi). */
export function throttleEnabled(config: Pick<ConfigService, 'get'>): boolean {
  const v = config.get<string>('THROTTLE_ENABLED');
  if (v === 'true') return true;
  if (v === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

/**
 * Tezlik cheklovi (IP bo'yicha; REDIS_URL bo'lsa Redis'da, bo'lmasa xotirada). Umumiy chegara kengroq;
 * kirish, token yangilash va fayl yuklash kabi sezgir marshrutlarda `@Throttle()` bilan qattiqroq.
 * Guard AppModule'da boshqa global guardlardan OLDIN import qilinadi: 401/403 qaytgan so'rovlar ham sanaladi.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: Number.parseInt(config.get<string>('THROTTLE_LIMIT') ?? '', 10) || 300 }],
        skipIf: () => !throttleEnabled(config),
        // REDIS_URL berilsa hisoblagichlar umumiy (Redis'da); aks holda bitta nusxaning xotirasida
        ...(config.get<string>('REDIS_URL') ? { storage: new RedisThrottlerStorage(config.get<string>('REDIS_URL')!) } : {}),
        errorMessage: 'Juda ko‘p so‘rov yuborildi. Biroz kutib, qayta urinib ko‘ring.',
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class ThrottleModule {}

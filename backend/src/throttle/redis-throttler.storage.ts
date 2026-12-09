import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface.js';
import { Redis } from 'ioredis';

/**
 * Hisoblagich + bloklash bitta atomik skriptda: parallel so'rovlar ikki nusxada ham to'g'ri sanaladi.
 * Qaytadi: [urinishlar, oyna tugashigacha ms, bloklanganmi, blok tugashigacha ms]
 */
const SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then return {hits, ttl, 1, blocked} end
if hits > tonumber(ARGV[2]) and tonumber(ARGV[3]) > 0 then
  redis.call('SET', KEYS[2], 1, 'PX', ARGV[3])
  return {hits, ttl, 1, tonumber(ARGV[3])}
end
return {hits, ttl, 0, 0}
`;

/**
 * Tezlik cheklovi hisoblagichlari Redis'da: bir nechta backend nusxasi umumiy hisobni ko'radi.
 * Redis ishlamasa so'rovlar to'xtatilmaydi: vaqtincha har nusxaning xotirasiga o'tiladi (xatolik logga yoziladi).
 */
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly log = new Logger('RedisThrottler');
  private readonly redis: Redis;
  private readonly fallback = new ThrottlerStorageService();
  private lastWarn = 0;

  constructor(url: string) {
    this.redis = new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 2000, lazyConnect: false });
    this.redis.on('error', (e: Error) => this.warn(`Redis xatosi: ${e.message}`));
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    const base = `throttle:${throttlerName}:${key}`;
    try {
      const [hits, pttl, blocked, blockTtl] = (await this.redis.eval(SCRIPT, 2, base, `${base}:block`, ttl, limit, blockDuration)) as number[];
      return {
        totalHits: hits!,
        timeToExpire: Math.max(Math.ceil(pttl! / 1000), 0),
        isBlocked: blocked === 1,
        timeToBlockExpire: blocked === 1 ? Math.max(Math.ceil(blockTtl! / 1000), 0) : 0,
      };
    } catch (e) {
      this.warn(`Redis ishlamayapti, xotiraga o'tildi: ${(e as Error).message}`);
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  async onModuleDestroy() {
    this.redis.disconnect();
  }

  private warn(msg: string) {
    const now = Date.now();
    if (now - this.lastWarn > 30_000) {
      this.lastWarn = now;
      this.log.warn(msg);
    }
  }
}

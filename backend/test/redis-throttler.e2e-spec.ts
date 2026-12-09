import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { RedisThrottlerStorage } from './../src/throttle/redis-throttler.storage.js';

const URL = process.env.REDIS_URL || 'redis://localhost:6390';

describe('RedisThrottlerStorage (haqiqiy Redis)', () => {
  const stores: RedisThrottlerStorage[] = [];
  // Ulanish o'rnatilguncha (ilova ishga tushganda bu ilk so'rovdan ancha oldin bo'ladi) biroz kutamiz
  const make = async (url = URL) => {
    const s = new RedisThrottlerStorage(url);
    stores.push(s);
    await new Promise((r) => setTimeout(r, 250));
    return s;
  };
  afterAll(async () => {
    for (const s of stores) await s.onModuleDestroy();
  });

  it('urinishlarni sanaydi va oyna tugashini qaytaradi', async () => {
    const s = await make();
    const key = randomUUID();
    const a = await s.increment(key, 60_000, 3, 0, 'default');
    const b = await s.increment(key, 60_000, 3, 0, 'default');
    expect(a.totalHits).toBe(1);
    expect(b.totalHits).toBe(2);
    expect(b.timeToExpire).toBeGreaterThan(50);
    expect(b.timeToExpire).toBeLessThanOrEqual(60);
    expect(b.isBlocked).toBe(false);
  });

  it('ikki nusxa (ikki ulanish) umumiy hisobni ko‘radi', async () => {
    const one = await make();
    const two = await make();
    const key = randomUUID();
    await one.increment(key, 60_000, 10, 0, 'default');
    const r = await two.increment(key, 60_000, 10, 0, 'default');
    expect(r.totalHits).toBe(2);
  });

  it('parallel so‘rovlar yo‘qolmaydi (atomik)', async () => {
    const s = await make();
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 50 }, () => s.increment(key, 60_000, 1000, 0, 'default')));
    expect(Math.max(...results.map((r) => r.totalHits))).toBe(50);
  });

  it('chegaradan oshganda bloklaydi', async () => {
    const s = await make();
    const key = randomUUID();
    await s.increment(key, 60_000, 2, 30_000, 'login');
    await s.increment(key, 60_000, 2, 30_000, 'login');
    const third = await s.increment(key, 60_000, 2, 30_000, 'login');
    expect(third.isBlocked).toBe(true);
    expect(third.timeToBlockExpire).toBeGreaterThan(20);
  });

  it('oyna tugagach hisob nolga qaytadi', async () => {
    const s = await make();
    const key = randomUUID();
    await s.increment(key, 300, 5, 0, 'default');
    await new Promise((r) => setTimeout(r, 450));
    expect((await s.increment(key, 300, 5, 0, 'default')).totalHits).toBe(1);
  });

  it('Redis ishlamasa so‘rovlar o‘tkazib yuboriladi (xotiraga o‘tadi), 500 bermaydi', async () => {
    const s = await make('redis://127.0.0.1:1'); // hech narsa tinglamaydigan port
    const key = randomUUID();
    const a = await s.increment(key, 60_000, 5, 0, 'default');
    const b = await s.increment(key, 60_000, 5, 0, 'default');
    expect([a.totalHits, b.totalHits]).toEqual([1, 2]);
  });
});

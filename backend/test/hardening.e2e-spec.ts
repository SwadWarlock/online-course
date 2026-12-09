import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';

const WEBHOOK_SECRET = 'test-webhook-secret-123456';

class FakeTelegram {
  sent: { chatId: string | number; text: string }[] = [];
  botUsername = 'test_bot';
  enabled = false;
  webhookEnabled = true;
  webhookSecret = WEBHOOK_SECRET;
  webhookUrl = 'https://example.uz/telegram/webhook';
  async sendMessage(chatId: string | number, text: string) {
    this.sent.push({ chatId, text });
  }
}

const saved = { ...process.env };
let seq = 0;
const phoneNo = () => `+99890${String((Date.now() + ++seq) % 10_000_000).padStart(7, '0')}`;

describe('Production himoyasi (e2e)', () => {
  let app: INestApplication<App>;
  let bot: FakeTelegram;

  async function boot(env: Record<string, string> = {}) {
    Object.assign(process.env, env);
    bot = new FakeTelegram();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(bot)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    return app;
  }

  afterEach(async () => {
    await app.get(PrismaService).loginChallenge.deleteMany({ where: { createdAt: { gte: new Date(Date.now() - 5 * 60_000) }, telegramId: null, codeHash: null } });
    await app.close();
    for (const k of ['THROTTLE_ENABLED', 'TRUST_PROXY']) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  describe('xavfsizlik sarlavhalari', () => {
    it('barcha javoblarda; X-Powered-By yo‘q', async () => {
      await boot();
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(res.headers['x-powered-by']).toBeUndefined();
      // xato javoblarida ham
      const notFound = await request(app.getHttpServer()).get('/yoq-marshrut');
      expect(notFound.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('tezlik cheklovi', () => {
    it('kirish so‘rovi IP bo‘yicha 5/daqiqa; boshqa IP ta’sirlanmaydi; health cheklanmaydi', async () => {
      await boot({ THROTTLE_ENABLED: 'true', TRUST_PROXY: '1' });
      const hit = (ip: string) =>
        request(app.getHttpServer()).post('/auth/telegram/request').set('X-Forwarded-For', ip).send({ phone: phoneNo() });

      for (let i = 0; i < 5; i++) await hit('203.0.113.10').expect(200);
      const blocked = await hit('203.0.113.10').expect(429);
      expect(JSON.stringify(blocked.body)).toMatch(/Juda ko‘p so‘rov/);
      expect(blocked.headers['retry-after']).toBeTruthy();

      // boshqa mijoz (boshqa IP) bloklanmagan
      await hit('203.0.113.20').expect(200);

      // monitoring (health) hech qachon cheklanmaydi
      for (let i = 0; i < 30; i++) await request(app.getHttpServer()).get('/health').set('X-Forwarded-For', '203.0.113.10').expect(200);
    });

    it('THROTTLE_ENABLED=false bo‘lsa cheklanmaydi', async () => {
      await boot({ THROTTLE_ENABLED: 'false', TRUST_PROXY: '1' });
      for (let i = 0; i < 8; i++) {
        await request(app.getHttpServer()).post('/auth/telegram/request').set('X-Forwarded-For', '203.0.113.30').send({ phone: phoneNo() }).expect(200);
      }
    });

    it('proksiga ishonilmasa (TRUST_PROXY yo‘q) soxta X-Forwarded-For cheklovni aylanib o‘tolmaydi', async () => {
      await boot({ THROTTLE_ENABLED: 'true' });
      delete process.env.TRUST_PROXY;
      // har safar boshqa IP "soxtalashtiriladi", lekin haqiqiy ulanish bitta: baribir cheklanadi
      const results: number[] = [];
      for (let i = 0; i < 7; i++) {
        const r = await request(app.getHttpServer()).post('/auth/telegram/request').set('X-Forwarded-For', `198.51.100.${i + 1}`).send({ phone: phoneNo() });
        results.push(r.status);
      }
      expect(results.filter((s) => s === 429).length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Telegram webhook', () => {
    const update = (text: string) => ({
      update_id: 1,
      message: { message_id: 1, from: { id: 777 }, chat: { id: 777, type: 'private' }, text },
    });

    it('maxfiy kalitsiz yoki noto‘g‘ri kalit bilan marshrut mavjud emas (404)', async () => {
      await boot();
      await request(app.getHttpServer()).post('/telegram/webhook').send(update('/start')).expect(404);
      await request(app.getHttpServer()).post('/telegram/webhook').set('X-Telegram-Bot-Api-Secret-Token', 'boshqa-kalit').send(update('/start')).expect(404);
      await request(app.getHttpServer()).post('/telegram/webhook').set('X-Telegram-Bot-Api-Secret-Token', WEBHOOK_SECRET + 'x').send(update('/start')).expect(404);
      expect(bot.sent).toHaveLength(0);
    });

    it('to‘g‘ri kalit bilan yangilanish qayta ishlanadi (bot javob beradi)', async () => {
      await boot();
      await request(app.getHttpServer())
        .post('/telegram/webhook')
        .set('X-Telegram-Bot-Api-Secret-Token', WEBHOOK_SECRET)
        .send(update('/start'))
        .expect(200);
      // ishlov fonda: javobni biroz kutamiz
      await expect.poll(() => bot.sent.length, { timeout: 5000 }).toBe(1);
      expect(bot.sent[0]!.chatId).toBe(777);
    });

    it('begona shakldagi tana (update_id yo‘q) e’tiborsiz qoldiriladi, xato bermaydi', async () => {
      await boot();
      await request(app.getHttpServer())
        .post('/telegram/webhook')
        .set('X-Telegram-Bot-Api-Secret-Token', WEBHOOK_SECRET)
        .send({ hello: 'world' })
        .expect(200);
      expect(bot.sent).toHaveLength(0);
    });

    it('webhook sozlanmagan bo‘lsa marshrut yo‘q', async () => {
      await boot();
      bot.webhookEnabled = false;
      await request(app.getHttpServer())
        .post('/telegram/webhook')
        .set('X-Telegram-Bot-Api-Secret-Token', WEBHOOK_SECRET)
        .send(update('/start'))
        .expect(404);
    });
  });
});

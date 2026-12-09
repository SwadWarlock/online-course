import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';

class FakeTelegram {
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage() {}
}

async function boot(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TelegramApi)
    .useValue(new FakeTelegram())
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  await app.init();
  return app;
}

describe('Refresh tokenlar bazada: qayta ishga tushishdan omon qoladi (e2e)', () => {
  let phone: string;
  let userId: string;

  beforeEach(async () => {
    phone = `+99899${String(Date.now() % 10_000_000).padStart(7, '0')}`;
    const app = await boot();
    const user = await app.get(PrismaService).user.create({ data: { phone, name: 'Persistence Test' } });
    userId = user.id;
    await app.close();
  });

  afterEach(async () => {
    const app = await boot();
    const prisma = app.get(PrismaService);
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await app.close();
  });

  it('bir nusxada berilgan token boshqa (yangi ishga tushgan) nusxada yangilanadi', async () => {
    const first = await boot();
    const pair = await first.get(TokenService).issue(userId, { method: 'test' });
    await first.close(); // "server o'chdi"

    const second = await boot(); // "server qayta ishga tushdi"
    const refreshed = await request(second.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
    expect(refreshed.body.accessToken).toBeTruthy();
    expect(refreshed.body.refreshToken).not.toBe(pair.refreshToken);

    // yangi access token ishlaydi
    await request(second.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .expect(200);
    await second.close();
  });

  it('ishlatilgan tokenni qayta ishlatish (o‘g‘irlik) butun sessiyani yopadi — nusxalar orasida ham', async () => {
    const a = await boot();
    const b = await boot();
    const pair = await a.get(TokenService).issue(userId, { method: 'test' });

    // 1-nusxa tokenni almashtiradi
    const ok = await request(a.getHttpServer()).post('/auth/refresh').send({ refreshToken: pair.refreshToken }).expect(200);

    // O'g'ri eski tokenni 2-nusxada ishlatmoqchi: rad etiladi va butun oila bekor qilinadi
    await request(b.getHttpServer()).post('/auth/refresh').send({ refreshToken: pair.refreshToken }).expect(401);
    // Halol foydalanuvchining yangi tokeni ham endi ishlamaydi (qayta kirish kerak)
    await request(a.getHttpServer()).post('/auth/refresh').send({ refreshToken: ok.body.refreshToken }).expect(401);

    await a.close();
    await b.close();
  });

  it('chiqish (logout) tokenni bekor qiladi', async () => {
    const app = await boot();
    const pair = await app.get(TokenService).issue(userId, { method: 'test' });
    await request(app.getHttpServer()).post('/auth/logout').send({ refreshToken: pair.refreshToken }).expect(204);
    await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: pair.refreshToken }).expect(401);
    await app.close();
  });

  it('parallel yangilash: faqat bittasi muvaffaqiyatli', async () => {
    const app = await boot();
    const pair = await app.get(TokenService).issue(userId, { method: 'test' });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: pair.refreshToken })),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 401)).toHaveLength(4);
    await app.close();
  });
});

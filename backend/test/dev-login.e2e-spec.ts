import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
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

describe('Dev login (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let phone: string;
  const saved = { DEV_LOGIN: process.env.DEV_LOGIN, NODE_ENV: process.env.NODE_ENV };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(new FakeTelegram())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    phone = `+99898${String(Date.now() % 10_000_000).padStart(7, '0')}`;
    await prisma.user.create({ data: { phone, name: 'Dev Test' } });
  });

  afterEach(async () => {
    process.env.DEV_LOGIN = saved.DEV_LOGIN;
    process.env.NODE_ENV = saved.NODE_ENV;
    await prisma.user.deleteMany({ where: { phone } });
    await app.close();
  });

  it('yoqilmagan bo‘lsa mavjud emas (404)', async () => {
    process.env.DEV_LOGIN = 'false';
    await request(app.getHttpServer()).post('/dev/login').send({ phone }).expect(404);
  });

  it('DEV_LOGIN=true bo‘lsa token beradi va u ishlaydi', async () => {
    process.env.DEV_LOGIN = 'true';
    const res = await request(app.getHttpServer()).post('/dev/login').send({ phone }).expect(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();

    const me = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);
    expect(me.body.phone).toBe(phone);

    // yo'q foydalanuvchi va noto'g'ri kirish
    await request(app.getHttpServer()).post('/dev/login').send({ phone: '+998990000000' }).expect(404);
    await request(app.getHttpServer()).post('/dev/login').send({ phone: 123 }).expect(400);
  });

  it('production da DEV_LOGIN yoqilgan bo‘lsa ham ishlamaydi', async () => {
    process.env.DEV_LOGIN = 'true';
    process.env.NODE_ENV = 'production';
    await request(app.getHttpServer()).post('/dev/login').send({ phone }).expect(404);
  });
});

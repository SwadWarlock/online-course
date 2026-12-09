import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import { TelegramUpdateHandler } from './../src/telegram/telegram-update.handler.js';

class FakeTelegram {
  sent: { chatId: string | number; text: string; extra?: unknown }[] = [];
  botUsername = 'kurshub_test_bot';
  enabled = false;
  async sendMessage(chatId: string | number, text: string, extra?: unknown) {
    this.sent.push({ chatId, text, extra });
  }
  last() {
    return this.sent[this.sent.length - 1];
  }
  lastCode(): string {
    const m = this.last()?.text.match(/kodi: (\d{6})/);
    if (!m) throw new Error('Kod yuborilmagan: ' + this.last()?.text);
    return m[1];
  }
}

let seq = 0;
function uniquePhone() {
  const n = String(Date.now() % 10_000_000).padStart(7, '0');
  seq += 1;
  return `+99890${String((Number(n) + seq) % 10_000_000).padStart(7, '0')}`;
}

describe('Telegram bot orqali kirish (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let bot: FakeTelegram;
  let handler: TelegramUpdateHandler;
  let phone: string;
  let tgId: number;

  beforeEach(async () => {
    bot = new FakeTelegram();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(bot)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    handler = app.get(TelegramUpdateHandler);
    phone = uniquePhone();
    tgId = 700_000_000 + seq;
  });

  afterEach(async () => {
    await prisma.loginChallenge.deleteMany({ where: { phone } });
    await prisma.user.deleteMany({ where: { phone } });
    await app.close();
  });

  const server = () => app.getHttpServer();
  const startUpdate = (text: string, id = tgId) => ({
    update_id: 1,
    message: { message_id: 1, from: { id }, chat: { id, type: 'private' }, text },
  });
  const contactUpdate = (contactPhone: string, userId: number, fromId = tgId) => ({
    update_id: 2,
    message: {
      message_id: 2,
      from: { id: fromId },
      chat: { id: fromId, type: 'private' },
      contact: { phone_number: contactPhone, user_id: userId },
    },
  });

  async function requestToken() {
    const res = await request(server())
      .post('/auth/telegram/request')
      .send({ phone })
      .expect(200);
    return (res.body.botLink as string).split('?start=')[1];
  }

  it('yangi foydalanuvchi: bot orqali tasdiqlab, kirib, /me ni oladi', async () => {
    const token = await requestToken();

    await handler.handle(startUpdate(`/start ${token}`));
    expect(JSON.stringify(bot.last().extra)).toContain('request_contact');

    await handler.handle(contactUpdate(phone.slice(1), tgId));
    const code = bot.lastCode();

    // noto'g'ri kod
    const wrong = code === '000000' ? '111111' : '000000';
    await request(server())
      .post('/auth/telegram/verify')
      .send({ phone, code: wrong })
      .expect(401);

    const ok = await request(server())
      .post('/auth/telegram/verify')
      .send({ phone, code })
      .expect(200);
    expect(ok.body.accessToken).toBeTruthy();
    expect(ok.body.refreshToken).toBeTruthy();

    const me = await request(server())
      .get('/me')
      .set('Authorization', `Bearer ${ok.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ phone, role: 'STUDENT' });

    // kod qayta ishlatilmaydi
    await request(server())
      .post('/auth/telegram/verify')
      .send({ phone, code })
      .expect(401);

    // refresh ishlaydi
    const refreshed = await request(server())
      .post('/auth/refresh')
      .send({ refreshToken: ok.body.refreshToken })
      .expect(200);
    expect(refreshed.body.accessToken).toBeTruthy();
  });

  it('qaytib kiruvchi foydalanuvchiga kod darhol yuboriladi', async () => {
    await prisma.user.create({ data: { phone, telegramId: String(tgId) } });

    await request(server()).post('/auth/telegram/request').send({ phone }).expect(200);
    expect(bot.last().chatId).toBe(String(tgId));

    await request(server())
      .post('/auth/telegram/verify')
      .send({ phone, code: bot.lastCode() })
      .expect(200);
  });

  it('boshqa odamning kontakti qabul qilinmaydi', async () => {
    const token = await requestToken();
    await handler.handle(startUpdate(`/start ${token}`));
    const before = bot.sent.length;

    // user_id yuboruvchiga mos emas
    await handler.handle(contactUpdate(phone, tgId + 1));
    expect(bot.sent.length).toBe(before + 1);
    expect(bot.last().text).not.toMatch(/kodi/);
    expect(await prisma.user.findUnique({ where: { phone } })).toBeNull();
  });

  it('saytda kiritilgan raqamga mos kelmagan kontakt rad etiladi', async () => {
    const token = await requestToken();
    await handler.handle(startUpdate(`/start ${token}`));

    await handler.handle(contactUpdate('+998901111111', tgId));
    expect(bot.last().text).not.toMatch(/kodi/);
    expect(await prisma.user.findUnique({ where: { phone } })).toBeNull();
  });

  it('5 marta noto‘g‘ri kiritilgach to‘g‘ri kod ham ishlamaydi', async () => {
    await prisma.user.create({ data: { phone, telegramId: String(tgId) } });
    await request(server()).post('/auth/telegram/request').send({ phone }).expect(200);
    const code = bot.lastCode();
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i++) {
      await request(server())
        .post('/auth/telegram/verify')
        .send({ phone, code: wrong })
        .expect(401);
    }
    await request(server())
      .post('/auth/telegram/verify')
      .send({ phone, code })
      .expect(401);
  });

  it('himoyalangan marshrut tokensiz 401 beradi', async () => {
    await request(server()).get('/me').expect(401);
  });

  it('tur noto‘g‘ri bo‘lgan so‘rov 500 emas, 400 beradi', async () => {
    await request(server()).post('/auth/telegram/request').send({ phone: 123456789 }).expect(400);
    await request(server())
      .post('/auth/telegram/verify')
      .send({ phone: '+998901234567', code: { $ne: '' } })
      .expect(400);
    await request(server()).post('/auth/refresh').send({}).expect(400);
  });

  it('noto‘g‘ri telefon 400 beradi', async () => {
    await request(server())
      .post('/auth/telegram/request')
      .send({ phone: '12345678901' })
      .expect(400);
  });
});

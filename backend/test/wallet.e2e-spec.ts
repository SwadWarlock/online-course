import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RECEIPTS = mkdtempSync(join(tmpdir(), 'kurshub-receipts-'));
process.env.RECEIPTS_DIR = RECEIPTS;
process.env.PAYMENT_CARD_NUMBER = '8600 1234 5678 9012';
process.env.PAYMENT_CARD_HOLDER = 'TEST EGASI';

import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import type { Role } from './../src/generated/prisma/client.js';

class FakeTelegram {
  sent: { chatId: string | number; text: string }[] = [];
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage(chatId: string | number, text: string) {
    this.sent.push({ chatId, text });
  }
}

type U = Awaited<ReturnType<typeof makeUserImpl>>;
let seq = 0;
const phones: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);
let prismaRef: PrismaService;
let tokensRef: TokenService;

async function makeUserImpl(role: Role) {
  seq += 1;
  const phone = `+99899${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
  phones.push(phone);
  const user = await prismaRef.user.create({
    data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(960_000_000 + seq) },
  });
  if (role === 'TEACHER') {
    await prismaRef.teacherProfile.create({
      data: { userId: user.id, referralCode: `W${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' },
    });
  }
  const { accessToken } = await tokensRef.issue(user.id, { method: 'test' });
  return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
}

/** Haqiqiy rasm shart emas: tekshiruv fayl boshidagi imzoga qaraydi */
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), randomBytes(300)]);
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(300)]);
const webp = () => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), randomBytes(300)]);

describe('Hamyon: karta orqali to‘ldirish va balansdan xarid (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let bot: FakeTelegram;

  beforeEach(async () => {
    bot = new FakeTelegram();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(bot)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = prismaRef = app.get(PrismaService);
    tokensRef = app.get(TokenService);
  });

  afterEach(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    const orders = await prisma.order.findMany({
      where: { OR: [{ studentId: { in: ids } }, { course: { teacherId: { in: ids } } }] },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    const topUps = await prisma.topUp.findMany({ where: { userId: { in: ids } }, select: { id: true } });
    await prisma.ledgerTransaction.deleteMany({
      where: { OR: [{ orderId: { in: orderIds } }, { topUpId: { in: topUps.map((t) => t.id) } }] },
    });
    await prisma.topUp.deleteMany({ where: { userId: { in: ids } } });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.ledgerAccount.deleteMany({ where: { OR: [{ teacherId: { in: ids } }, { userId: { in: ids } }] } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    phones.length = 0;
    await app.close();
  });

  afterAll(() => rmSync(RECEIPTS, { recursive: true, force: true }));

  const server = () => app.getHttpServer();
  const makeUser = (role: Role) => makeUserImpl(role);

  const upload = (u: U | null, amount: number | string, body: Buffer, type = 'image/jpeg') => {
    const r = request(server()).post(`/wallet/topups?amount=${amount}`).set('Content-Type', type);
    return (u ? r.set(u.auth) : r).send(body);
  };
  const balanceOf = async (u: U) => (await request(server()).get('/wallet').set(u.auth).expect(200)).body.balance as number;

  /** Hisobni to'ldirilgan holatga keltiradi (chek yuborish + admin tasdig'i) */
  async function fund(user: U, admin: U, amount: number) {
    const res = await upload(user, amount, jpeg()).expect(201);
    await request(server()).post(`/admin/topups/${res.body.id}/approve`).set(admin.auth).send({}).expect(200);
  }

  async function publishedCourse(teacherId: string, price = 100_000n, status: 'PUBLISHED' | 'DRAFT' = 'PUBLISHED') {
    return prisma.course.create({
      data: { teacherId, slug: `w-${rnd()}-${rnd()}`, title: 'Hamyon kursi', price, status, publishedAt: new Date() },
    });
  }

  const buy = (u: U, courseId: string, extra: object = {}) =>
    request(server()).post('/orders').set(u.auth).send({ courseId, provider: 'BALANCE', ...extra });

  it('rekvizitlar faqat kirgan foydalanuvchiga beriladi', async () => {
    const user = await makeUser('STUDENT');
    await request(server()).get('/wallet/info').expect(401);
    const info = await request(server()).get('/wallet/info').set(user.auth).expect(200);
    expect(info.body).toMatchObject({ configured: true, card: { number: '8600 1234 5678 9012', holder: 'TEST EGASI' }, min: 10_000 });
    expect(await balanceOf(user)).toBe(0);
  });

  describe('chek yuborish', () => {
    it('JPEG, PNG va WebP qabul qilinadi; boshqa fayllar va noto‘g‘ri summa rad etiladi', async () => {
      const user = await makeUser('STUDENT');
      for (const [body, type] of [[jpeg(), 'image/jpeg'], [png(), 'image/png'], [webp(), 'image/webp']] as const) {
        const res = await upload(user, 50_000, body, type).expect(201);
        expect(res.body).toMatchObject({ status: 'PENDING', amount: 50_000, creditedAmount: null });
      }
      const other = await makeUser('STUDENT');
      // Content-Type yolg'on bo'lsa ham, fayl mazmuni tekshiriladi
      await upload(other, 50_000, Buffer.from('<html><script>alert(1)</script></html>'), 'image/jpeg').expect(400);
      await upload(other, 50_000, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml').expect(400);
      await upload(other, 50_000, Buffer.alloc(0)).expect(400);
      // Katta fayl: server 413 bilan javob berib, ulanishni yopadi (mijoz yozish paytida uzilishni ham ko'rishi mumkin)
      const big = await upload(other, 50_000, Buffer.concat([jpeg(), randomBytes(6 * 1024 * 1024)])).then(
        (r) => r.status,
        (e: NodeJS.ErrnoException) => e.code,
      );
      expect([413, 'ECANCELED', 'ECONNRESET', 'EPIPE']).toContain(big);
      await upload(other, 5_000, jpeg()).expect(400); // juda kam
      await upload(other, 999_999_999, jpeg()).expect(400); // juda ko'p
      await upload(other, 'abc', jpeg()).expect(400);
      await upload(null, 50_000, jpeg()).expect(401);
      expect(await prisma.topUp.count({ where: { userId: other.user.id } })).toBe(0);
    });

    it('kutilayotgan so‘rovlar 3 tadan oshmaydi; bir xil chek takror yuborilmaydi', async () => {
      const user = await makeUser('STUDENT');
      const same = jpeg();
      await upload(user, 50_000, same).expect(201);
      await upload(user, 60_000, same).expect(409); // xuddi shu fayl
      await upload(user, 50_000, jpeg()).expect(201);
      await upload(user, 50_000, jpeg()).expect(201);
      await upload(user, 50_000, jpeg()).expect(409); // 4-chi: chegara
    });

    it('chek rasmi egasi va adminga ochiq, boshqalarga yo‘q; xavfsizlik sarlavhalari bor', async () => {
      const owner = await makeUser('STUDENT');
      const stranger = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const body = png();
      const { body: created } = await upload(owner, 50_000, body, 'image/png').expect(201);

      const own = await request(server()).get(`/wallet/topups/${created.id}/receipt`).set(owner.auth).expect(200);
      expect(own.headers['content-type']).toBe('image/png');
      expect(own.headers['x-content-type-options']).toBe('nosniff');
      expect(own.headers['cache-control']).toMatch(/no-store/);
      await request(server()).get(`/wallet/topups/${created.id}/receipt`).set(admin.auth).expect(200);
      await request(server()).get(`/wallet/topups/${created.id}/receipt`).set(stranger.auth).expect(404);
      await request(server()).get(`/wallet/topups/${created.id}/receipt`).expect(401);
      expect(readdirSync(RECEIPTS).some((f) => f.startsWith(created.id))).toBe(true);
    });
  });

  describe('admin tasdig‘i', () => {
    it('tasdiqlash hamyonni to‘ldiradi, jurnal balanslangan, xabar yuboriladi', async () => {
      const user = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const { body: t } = await upload(user, 150_000, jpeg()).expect(201);

      await request(server()).get('/admin/topups').set(user.auth).expect(403);
      const queue = await request(server()).get('/admin/topups').set(admin.auth).expect(200);
      const row = queue.body.find((r: { id: string }) => r.id === t.id);
      expect(row).toMatchObject({ amount: 150_000, status: 'PENDING', user: { phone: user.user.phone } });

      await request(server()).post(`/admin/topups/${t.id}/approve`).set(user.auth).send({}).expect(403);
      const ok = await request(server()).post(`/admin/topups/${t.id}/approve`).set(admin.auth).send({}).expect(200);
      expect(ok.body).toMatchObject({ status: 'APPROVED', creditedAmount: 150_000, balance: 150_000 });

      expect(await balanceOf(user)).toBe(150_000);
      const me = await request(server()).get('/me').set(user.auth).expect(200);
      expect(me.body.balance).toBe(150_000);

      const tx = await prisma.ledgerTransaction.findUniqueOrThrow({ where: { topUpId: t.id }, include: { entries: { include: { account: true } } } });
      expect(tx.type).toBe('TOPUP');
      expect(tx.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
      const by = Object.fromEntries(tx.entries.map((e) => [e.account.key ?? e.account.type, e.amount]));
      expect(by.PLATFORM_CASH).toBe(150_000n);
      expect(by.USER_WALLET).toBe(-150_000n);
      expect(bot.sent.some((m) => /to'ldirildi/.test(m.text) && /150 000/.test(m.text))).toBe(true);

      // takroriy tasdiq ta'sir qilmaydi
      await request(server()).post(`/admin/topups/${t.id}/approve`).set(admin.auth).send({}).expect(409);
      await request(server()).post(`/admin/topups/${t.id}/reject`).set(admin.auth).send({ reason: 'kech' }).expect(409);
      expect(await balanceOf(user)).toBe(150_000);
    });

    it('admin chekdagi haqiqiy summani kiritib to‘g‘rilashi mumkin', async () => {
      const user = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const { body: t } = await upload(user, 100_000, jpeg()).expect(201);
      await request(server()).post(`/admin/topups/${t.id}/approve`).set(admin.auth).send({ amount: 90_000 }).expect(200);
      expect(await balanceOf(user)).toBe(90_000);
      const rows = await request(server()).get('/wallet/topups/mine').set(user.auth).expect(200);
      expect(rows.body[0]).toMatchObject({ status: 'APPROVED', amount: 100_000, creditedAmount: 90_000 });
    });

    it('rad etish: sabab shart, hamyonga tegmaydi, xuddi shu chekni tuzatib qayta yuborish mumkin', async () => {
      const user = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const body = jpeg();
      const { body: t } = await upload(user, 100_000, body).expect(201);

      await request(server()).post(`/admin/topups/${t.id}/reject`).set(admin.auth).send({}).expect(400);
      await request(server()).post(`/admin/topups/${t.id}/reject`).set(admin.auth).send({ reason: 'Summa mos kelmadi' }).expect(200);
      expect(await balanceOf(user)).toBe(0);
      expect(bot.sent.some((m) => /rad etildi/.test(m.text) && /Summa mos kelmadi/.test(m.text))).toBe(true);
      await request(server()).post(`/admin/topups/${t.id}/approve`).set(admin.auth).send({}).expect(409);

      // rad etilgandan keyin xuddi shu chekni to'g'ri summa bilan yuborish mumkin
      await upload(user, 90_000, body).expect(201);
    });

    it('parallel tasdiqlashlar bir marta ta’sir qiladi (balans ikki marta oshmaydi)', async () => {
      const user = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const { body: t } = await upload(user, 100_000, jpeg()).expect(201);

      const results = await Promise.all(
        Array.from({ length: 6 }, () => request(server()).post(`/admin/topups/${t.id}/approve`).set(admin.auth).send({})),
      );
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(5);
      expect(await balanceOf(user)).toBe(100_000);
      expect(await prisma.ledgerTransaction.count({ where: { topUpId: t.id } })).toBe(1);
    });

    it('bir xil chekning ikki nusxasi ikki marta hisobga o‘tmaydi', async () => {
      const user = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      // Poyga natijasida bir xil hash bilan ikkita PENDING qator paydo bo'lgan holatni qo'lda yaratamiz
      const sha = randomBytes(32).toString('hex');
      const mk = () =>
        prisma.topUp.create({
          data: { userId: user.user.id, amount: 100_000n, receiptFile: `${crypto.randomUUID()}.jpg`, receiptMime: 'image/jpeg', receiptSha256: sha },
        });
      const [a, b] = [await mk(), await mk()];

      const results = await Promise.all(
        [a.id, b.id].map((id) => request(server()).post(`/admin/topups/${id}/approve`).set(admin.auth).send({})),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await balanceOf(user)).toBe(100_000);
    });
  });

  describe('balansdan kurs sotib olish', () => {
    it('xarid: balans kamayadi, kurs ochiladi, jurnal va ustoz hisobi to‘g‘ri', async () => {
      const teacher = await makeUser('TEACHER');
      const student = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const course = await publishedCourse(teacher.user.id, 100_000n);
      await fund(student, admin, 150_000);

      const res = await buy(student, course.id).expect(201);
      expect(res.body).toMatchObject({ status: 'PAID', provider: 'BALANCE', amount: 100_000 });
      expect(await balanceOf(student)).toBe(50_000);
      expect(await prisma.enrollment.count({ where: { userId: student.user.id, courseId: course.id } })).toBe(1);

      // jurnal: hamyon -100 000 (debet), ustoz 80 000, platforma 20 000 (Start: 20%)
      const tx = await prisma.ledgerTransaction.findFirstOrThrow({
        where: { orderId: res.body.id, type: 'SALE' },
        include: { entries: { include: { account: true } } },
      });
      expect(tx.entries).toHaveLength(3);
      expect(tx.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
      const by = Object.fromEntries(tx.entries.map((e) => [e.account.key ?? e.account.type, e.amount]));
      expect(by.USER_WALLET).toBe(100_000n);
      expect(by.TEACHER_BALANCE).toBe(-80_000n);
      expect(by.PLATFORM_REVENUE).toBe(-20_000n);

      await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(200);
      expect(bot.sent.some((m) => /Yangi sotuv/.test(m.text) && /80 000/.test(m.text))).toBe(true);
      const earnings = await request(server()).get('/teachers/me/earnings').set(teacher.auth).expect(200);
      expect(earnings.body).toMatchObject({ balance: 80_000, salesCount: 1 });

      // qayta sotib olib bo'lmaydi
      await buy(student, course.id).expect(409);
    });

    it('mablag‘ yetmasa 402 va yetmayotgan summa; hech narsa o‘zgarmaydi', async () => {
      const teacher = await makeUser('TEACHER');
      const student = await makeUser('STUDENT');
      const course = await publishedCourse(teacher.user.id, 100_000n);

      const res = await buy(student, course.id).expect(402);
      expect(res.body).toMatchObject({ balance: 0, price: 100_000, missing: 100_000 });
      expect(await prisma.order.count({ where: { studentId: student.user.id } })).toBe(0);
      expect(await prisma.enrollment.count({ where: { userId: student.user.id } })).toBe(0);
    });

    it('cheklovlar: o‘z kursi, e’lon qilinmagan kurs, begona provayder', async () => {
      const teacher = await makeUser('TEACHER');
      const student = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      await fund(student, admin, 200_000);
      const own = await publishedCourse(teacher.user.id);
      const draft = await publishedCourse(teacher.user.id, 100_000n, 'DRAFT');
      await fund(teacher, admin, 200_000);

      await buy(teacher, own.id).expect(400);
      await buy(student, draft.id).expect(404);
      await request(server()).post('/orders').set(student.auth).send({ courseId: own.id, provider: 'PAYME' }).expect(400);
      await request(server()).post('/orders').send({ courseId: own.id, provider: 'BALANCE' }).expect(401);
    });

    it('parallel xaridlar balansdan ortiq sarflay olmaydi', async () => {
      const teacher = await makeUser('TEACHER');
      const student = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const a = await publishedCourse(teacher.user.id, 100_000n);
      const b = await publishedCourse(teacher.user.id, 100_000n);
      await fund(student, admin, 150_000); // faqat bittasiga yetadi

      const results = await Promise.all([buy(student, a.id), buy(student, b.id), buy(student, a.id), buy(student, b.id)]);
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(await balanceOf(student)).toBe(50_000);
      expect(await prisma.enrollment.count({ where: { userId: student.user.id } })).toBe(1);
    });

    it('qaytarish: pul hamyonga qaytadi, kirish yopiladi, jurnal nolga tushadi', async () => {
      const teacher = await makeUser('TEACHER');
      const student = await makeUser('STUDENT');
      const admin = await makeUser('ADMIN');
      const course = await publishedCourse(teacher.user.id, 100_000n);
      await fund(student, admin, 150_000);
      const order = (await buy(student, course.id).expect(201)).body;
      expect(await balanceOf(student)).toBe(50_000);

      await request(server()).post(`/admin/orders/${order.id}/refund`).set(admin.auth).expect(200);
      expect(await balanceOf(student)).toBe(150_000); // to'liq qaytdi
      await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(403);
      expect(bot.sent.some((m) => /hamyoningizga qaytarildi/.test(m.text))).toBe(true);
      const earnings = await request(server()).get('/teachers/me/earnings').set(teacher.auth).expect(200);
      expect(earnings.body).toMatchObject({ balance: 0, salesCount: 0 });

      // qaytarilgach yana sotib olish mumkin
      await buy(student, course.id).expect(201);
      expect(await balanceOf(student)).toBe(50_000);
    });
  });
});

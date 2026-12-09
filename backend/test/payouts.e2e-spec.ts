process.env.MOCK_PAYMENTS = 'true';
process.env.PAYOUT_HOLD_DAYS = '14';
process.env.PAYOUT_MIN_AMOUNT = '100000';
import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { PaymentsService } from './../src/orders/payments.service.js';
import { MaintenanceService } from './../src/maintenance/maintenance.service.js';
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

type TestUser = Awaited<ReturnType<typeof makeUserImpl>>;
let seq = 0;
const phones: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);
let prismaRef: PrismaService;
let tokensRef: TokenService;

async function makeUserImpl(role: Role) {
  seq += 1;
  const phone = `+99895${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
  phones.push(phone);
  const user = await prismaRef.user.create({
    data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(970_000_000 + seq) },
  });
  if (role === 'TEACHER') {
    await prismaRef.teacherProfile.create({
      data: { userId: user.id, referralCode: `P${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' },
    });
  }
  const { accessToken } = await tokensRef.issue(user.id, { method: 'test' });
  return { user, auth: { Authorization: `Bearer ${accessToken}` } };
}

describe('Payout va tozalash (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let payments: PaymentsService;
  let maintenance: MaintenanceService;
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
    payments = app.get(PaymentsService);
    maintenance = app.get(MaintenanceService);
  });

  afterEach(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    const orders = await prisma.order.findMany({
      where: { OR: [{ studentId: { in: ids } }, { course: { teacherId: { in: ids } } }] },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    const payouts = await prisma.payout.findMany({ where: { teacherId: { in: ids } }, select: { id: true } });
    await prisma.ledgerTransaction.deleteMany({
      where: { OR: [{ orderId: { in: orderIds } }, { payoutId: { in: payouts.map((p) => p.id) } }] },
    });
    await prisma.payout.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.ledgerAccount.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.loginChallenge.deleteMany({ where: { phone: { in: phones } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    phones.length = 0;
    await app.close();
  });

  const server = () => app.getHttpServer();
  const makeUser = (role: Role) => makeUserImpl(role);

  /** To'langan sotuv: ustozga 280 000 (Start, 350 000 so'm). matured=true: ushlab turish muddati o'tgan. */
  async function sale(teacher: TestUser, student: TestUser, matured: boolean) {
    const course = await prisma.course.create({
      data: {
        teacherId: teacher.user.id,
        slug: `p-${rnd()}-${rnd()}`,
        title: 'Kurs',
        price: 350_000n,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    const order = await prisma.order.create({
      data: { studentId: student.user.id, courseId: course.id, amount: 350_000n, provider: 'MOCK', commissionBps: 2000 },
    });
    await payments.settle({ orderId: order.id, provider: 'MOCK', providerTxnId: `mock-${order.id}`, amount: 350_000n });
    if (matured) {
      await prisma.order.update({ where: { id: order.id }, data: { paidAt: new Date(Date.now() - 20 * 86_400_000) } });
    }
    return order.id;
  }

  const requestPayout = (t: TestUser, amount: number) =>
    request(server()).post('/payouts').set(t.auth).send({ amount, destination: '8600 1234 5678 9012' });
  const earnings = async (t: TestUser) => (await request(server()).get('/teachers/me/earnings').set(t.auth).expect(200)).body;

  it('ushlab turish muddati, so‘rov, band qilish va admin to‘lovi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const admin = await makeUser('ADMIN');
    await sale(teacher, student, true); // yechish mumkin: 280 000
    await sale(teacher, student, false); // 14 kun ushlab turiladi: 280 000

    expect(await earnings(teacher)).toMatchObject({
      balance: 560_000, onHold: 280_000, reserved: 0, available: 280_000, holdDays: 14, minPayout: 100_000,
    });

    await requestPayout(teacher, 50_000).expect(400); // eng kam summadan past
    const tooMuch = await requestPayout(teacher, 300_000).expect(400); // mavjuddan ko'p
    expect(JSON.stringify(tooMuch.body)).toMatch(/280 000/);
    await request(server()).post('/payouts').set(student.auth).send({ amount: 100_000, destination: '8600 1234 5678 9012' }).expect(403);

    const created = await requestPayout(teacher, 280_000).expect(201);
    expect(created.body).toMatchObject({ status: 'REQUESTED', amount: 280_000 });
    expect(await earnings(teacher)).toMatchObject({ reserved: 280_000, available: 0 });
    await requestPayout(teacher, 100_000).expect(400); // band qilingan summa qayta ishlatilmaydi

    // admin
    await request(server()).get('/admin/payouts').set(teacher.auth).expect(403);
    const queue = await request(server()).get('/admin/payouts').set(admin.auth).expect(200);
    const row = queue.body.find((p: { id: string }) => p.id === created.body.id);
    expect(row.destination).toBe('8600 1234 5678 9012');

    await request(server()).post(`/admin/payouts/${created.body.id}/pay`).set(teacher.auth).send({}).expect(403);
    await request(server())
      .post(`/admin/payouts/${created.body.id}/pay`)
      .set(admin.auth)
      .send({ externalRef: 'BANK-123' })
      .expect(200);
    await request(server()).post(`/admin/payouts/${created.body.id}/pay`).set(admin.auth).send({}).expect(409);
    await request(server()).post(`/admin/payouts/${created.body.id}/reject`).set(admin.auth).send({ reason: 'kech' }).expect(409);

    // ledger: PAYOUT jurnali, yig'indi 0, qoldiq kamaydi
    const tx = await prisma.ledgerTransaction.findUniqueOrThrow({
      where: { payoutId: created.body.id },
      include: { entries: true },
    });
    expect(tx.type).toBe('PAYOUT');
    expect(tx.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
    expect(await earnings(teacher)).toMatchObject({ balance: 280_000, reserved: 0, onHold: 280_000, available: 0 });
    expect(bot.sent.some((m) => /Pul o'tkazildi/.test(m.text) && /BANK-123/.test(m.text))).toBe(true);

    const mine = await request(server()).get('/payouts/mine').set(teacher.auth).expect(200);
    expect(mine.body[0]).toMatchObject({ status: 'PAID', externalRef: 'BANK-123' });
  });

  it('rad etilgan so‘rov summani qaytarib ozod qiladi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const admin = await makeUser('ADMIN');
    await sale(teacher, student, true);

    const p = await requestPayout(teacher, 280_000).expect(201);
    await request(server()).post(`/admin/payouts/${p.body.id}/reject`).set(admin.auth).send({}).expect(400); // sabab shart
    await request(server())
      .post(`/admin/payouts/${p.body.id}/reject`)
      .set(admin.auth)
      .send({ reason: 'Karta raqami noto‘g‘ri' })
      .expect(200);
    await request(server()).post(`/admin/payouts/${p.body.id}/pay`).set(admin.auth).send({}).expect(409);

    expect(await earnings(teacher)).toMatchObject({ reserved: 0, available: 280_000, balance: 280_000 });
    expect(bot.sent.some((m) => /Karta raqami noto‘g‘ri/.test(m.text))).toBe(true);
    expect(await prisma.ledgerTransaction.count({ where: { payoutId: p.body.id } })).toBe(0);
  });

  it('parallel so‘rovlar mavjud qoldiqdan oshib keta olmaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    for (let i = 0; i < 3; i++) await sale(teacher, student, true); // 840 000

    const results = await Promise.all(Array.from({ length: 5 }, () => requestPayout(teacher, 500_000)));
    const codes = results.map((r) => r.status).sort();
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 400)).toHaveLength(4);
    expect(await earnings(teacher)).toMatchObject({ reserved: 500_000, available: 340_000 });
  });

  it('so‘rovdan keyin qaytarish bo‘lsa, to‘lash rad etiladi va so‘rov saqlanadi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const admin = await makeUser('ADMIN');
    const orderId = await sale(teacher, student, true);
    const p = await requestPayout(teacher, 280_000).expect(201);

    await request(server()).post(`/admin/orders/${orderId}/refund`).set(admin.auth).expect(200);
    const res = await request(server()).post(`/admin/payouts/${p.body.id}/pay`).set(admin.auth).send({}).expect(409);
    expect(JSON.stringify(res.body)).toMatch(/yetarli emas/);

    const still = await prisma.payout.findUniqueOrThrow({ where: { id: p.body.id } });
    expect(still.status).toBe('REQUESTED'); // tranzaksiya qaytarildi
    expect(await prisma.ledgerTransaction.count({ where: { payoutId: p.body.id } })).toBe(0);
  });

  it('muddati o‘tgan PENDING buyurtmalar FAILED bo‘ladi, to‘langanlariga tegilmaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await prisma.course.create({
      data: { teacherId: teacher.user.id, slug: `m-${rnd()}-${rnd()}`, title: 'K', price: 350_000n, status: 'PUBLISHED' },
    });
    const mk = (createdAt: Date) =>
      prisma.order.create({
        data: { studentId: student.user.id, courseId: course.id, amount: 350_000n, provider: 'MOCK', commissionBps: 2000, createdAt },
      });
    const old = await mk(new Date(Date.now() - 48 * 3_600_000));
    const fresh = await mk(new Date());
    const paidOldId = await sale(teacher, student, true);
    await prisma.order.update({ where: { id: paidOldId }, data: { createdAt: new Date(Date.now() - 48 * 3_600_000) } });

    expect(await maintenance.expirePendingOrders()).toBeGreaterThanOrEqual(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: old.id } })).status).toBe('FAILED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe('PENDING');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: paidOldId } })).status).toBe('PAID');

    // muddati tugagan buyurtmani to'lab bo'lmaydi
    await request(server()).post(`/payments/mock/${old.id}/pay`).set(student.auth).expect(409);
  });

  it('eski kirish urinishlari o‘chiriladi', async () => {
    const u = await makeUser('STUDENT');
    const phone = u.user.phone;
    const mkCh = (expiresAt: Date) =>
      prisma.loginChallenge.create({ data: { phone, linkToken: `t-${rnd()}-${rnd()}`, expiresAt } });
    const old = await mkCh(new Date(Date.now() - 3 * 86_400_000));
    const live = await mkCh(new Date(Date.now() + 600_000));

    expect(await maintenance.purgeLoginChallenges()).toBeGreaterThanOrEqual(1);
    expect(await prisma.loginChallenge.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.loginChallenge.findUnique({ where: { id: live.id } })).not.toBeNull();
  });
});

process.env.MOCK_PAYMENTS = 'true';
import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { PaymentsService } from './../src/orders/payments.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import type { Plan, Role } from './../src/generated/prisma/client.js';

class FakeTelegram {
  sent: { chatId: string | number; text: string }[] = [];
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage(chatId: string | number, text: string) {
    this.sent.push({ chatId, text });
  }
}

let seq = 0;
const phones: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Sotuv oqimi (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let payments: PaymentsService;
  let bot: FakeTelegram;

  beforeEach(async () => {
    bot = new FakeTelegram();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(bot)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    payments = app.get(PaymentsService);
  });

  afterEach(async () => {
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    const orders = await prisma.order.findMany({
      where: { OR: [{ studentId: { in: ids } }, { course: { teacherId: { in: ids } } }] },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    await prisma.ledgerTransaction.deleteMany({ where: { orderId: { in: orderIds } } }); // yozuvlar cascade
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.ledgerAccount.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    phones.length = 0;
    await app.close();
  });

  const server = () => app.getHttpServer();

  async function makeUser(role: Role, opts: { plan?: Plan; planUntil?: Date | null } = {}) {
    seq += 1;
    const phone = `+99894${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(950_000_000 + seq) },
    });
    let referralCode = '';
    if (role === 'TEACHER') {
      referralCode = `R${rnd()}${seq}`.toUpperCase().slice(0, 8);
      await prisma.teacherProfile.create({
        data: {
          userId: user.id,
          referralCode,
          status: 'APPROVED',
          plan: opts.plan ?? 'START',
          planUntil: opts.planUntil ?? null,
        },
      });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, referralCode, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  async function publishedCourse(teacherId: string, price = 350_000n) {
    return prisma.course.create({
      data: {
        teacherId,
        slug: `test-${rnd()}-${rnd()}`,
        title: 'Python asoslari',
        description: 'Tavsif',
        price,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        modules: {
          create: {
            title: '1-modul',
            position: 0,
            lessons: { create: { title: 'Birinchi dars', position: 0, type: 'TEXT', content: 'Yashirin dars matni' } },
          },
        },
      },
    });
  }

  const order = (u: { auth: Record<string, string> }, courseId: string, extra: object = {}) =>
    request(server()).post('/orders').set(u.auth).send({ courseId, provider: 'MOCK', ...extra });

  const entriesOf = async (orderId: string) => {
    const txs = await prisma.ledgerTransaction.findMany({
      where: { orderId },
      include: { entries: { include: { account: true } } },
    });
    return txs;
  };

  it('to‘liq oqim: buyurtma → to‘lov → yozilish → ledger → o‘qish', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await publishedCourse(teacher.user.id);

    // to'lashdan oldin kontent yopiq
    await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(403);

    const created = await order(student, course.id).expect(201);
    expect(created.body).toMatchObject({ amount: 350_000, status: 'PENDING', provider: 'MOCK' });
    expect(created.body.checkout.url).toBe(`/payments/mock/${created.body.id}/pay`);
    const orderId: string = created.body.id;

    // bir xil buyurtma qayta ishlatiladi
    const again = await order(student, course.id).expect(201);
    expect(again.body.id).toBe(orderId);

    const paid = await request(server()).post(`/payments/mock/${orderId}/pay`).set(student.auth).expect(200);
    expect(paid.body).toMatchObject({ status: 'PAID', duplicate: false });

    // takroriy to'lov: xavfsiz, ikkinchi marta ta'sir qilmaydi
    const dup = await request(server()).post(`/payments/mock/${orderId}/pay`).set(student.auth).expect(200);
    expect(dup.body.duplicate).toBe(true);

    // ledger: 1 ta SALE, yig'indi 0, Start tarifi = 20%
    const txs = await entriesOf(orderId);
    expect(txs).toHaveLength(1);
    const amounts = Object.fromEntries(
      txs[0].entries.map((e) => [e.account.key ?? 'TEACHER_BALANCE', e.amount]),
    );
    expect(txs[0].entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
    expect(amounts.TEACHER_BALANCE).toBe(-280_000n);
    expect(amounts.PLATFORM_REVENUE).toBe(-70_000n);
    expect(amounts.PROVIDER_FEE).toBe(7_000n);
    expect(amounts.PROVIDER_CLEARING).toBe(343_000n);

    // o'quvchi kontentga kiradi, boshqa o'quvchi kira olmaydi
    const learn = await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(200);
    expect(learn.body.modules[0].lessons[0].content).toBe('Yashirin dars matni');
    const stranger = await makeUser('STUDENT');
    await request(server()).get(`/learn/courses/${course.id}`).set(stranger.auth).expect(403);
    await request(server()).get(`/learn/courses/${course.id}`).set(teacher.auth).expect(200); // ustozning o'zi

    const mine = await request(server()).get('/my/courses').set(student.auth).expect(200);
    expect(mine.body.map((c: { courseId: string }) => c.courseId)).toEqual([course.id]);

    // sotib olingan kursni qayta sotib olib bo'lmaydi
    await order(student, course.id).expect(409);

    // xabarlar
    expect(bot.sent.some((m) => /To'lov qabul qilindi/.test(m.text))).toBe(true);
    expect(bot.sent.some((m) => /Yangi sotuv/.test(m.text) && /280 000/.test(m.text))).toBe(true);

    // ustoz daromadi
    const earnings = await request(server()).get('/teachers/me/earnings').set(teacher.auth).expect(200);
    expect(earnings.body).toMatchObject({ balance: 280_000, salesCount: 1 });
    expect(earnings.body.recentSales[0]).toMatchObject({ amount: 350_000, yourShare: 280_000 });
    await request(server()).get('/teachers/me/earnings').set(student.auth).expect(403);
  });

  it('komissiya: referral, Pro tarif va muddati tugagan Pro', async () => {
    const future = new Date(Date.now() + 30 * 86_400_000);
    const past = new Date(Date.now() - 86_400_000);
    const start = await makeUser('TEACHER');
    const pro = await makeUser('TEACHER', { plan: 'PRO', planUntil: future });
    const expired = await makeUser('TEACHER', { plan: 'PRO', planUntil: past });
    const student = await makeUser('STUDENT');

    const bps = async (t: typeof start, extra: object = {}) => {
      const c = await publishedCourse(t.user.id);
      const res = await order(student, c.id, extra).expect(201);
      const o = await prisma.order.findUniqueOrThrow({ where: { id: res.body.id } });
      return o.commissionBps;
    };

    expect(await bps(start)).toBe(2000);
    expect(await bps(start, { ref: start.referralCode })).toBe(1000); // o'z havolasi
    expect(await bps(start, { ref: 'BOSHQAKOD' })).toBe(2000); // begona kod ta'sir qilmaydi
    expect(await bps(pro)).toBe(1200);
    expect(await bps(pro, { ref: pro.referralCode })).toBe(500);
    expect(await bps(expired)).toBe(2000); // muddati tugagan: Start
  });

  it('buyurtma yaratishdagi cheklovlar', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await publishedCourse(teacher.user.id);
    const draft = await prisma.course.create({
      data: { teacherId: teacher.user.id, slug: `draft-${rnd()}`, title: 'Qoralama', price: 50_000n },
    });

    await order(teacher, course.id).expect(400); // o'z kursi
    await order(student, draft.id).expect(404); // e'lon qilinmagan
    await request(server())
      .post('/orders')
      .set(student.auth)
      .send({ courseId: course.id, provider: 'PAYME' })
      .expect(400); // sozlanmagan usul
    await request(server()).post('/orders').send({ courseId: course.id, provider: 'MOCK' }).expect(401);
  });

  it('boshqa foydalanuvchi buyurtmani to‘lay yoki ko‘ra olmaydi (404)', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const other = await makeUser('STUDENT');
    const course = await publishedCourse(teacher.user.id);
    const { body } = await order(student, course.id).expect(201);

    await request(server()).post(`/payments/mock/${body.id}/pay`).set(other.auth).expect(404);
    await request(server()).get(`/orders/${body.id}`).set(other.auth).expect(404);
    await request(server()).get(`/orders/${body.id}`).set(student.auth).expect(200);
  });

  it('summa mos kelmasa to‘lov rad etiladi, buyurtma PENDING qoladi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await publishedCourse(teacher.user.id);
    const { body } = await order(student, course.id).expect(201);

    await expect(
      payments.settle({ orderId: body.id, provider: 'MOCK', providerTxnId: 'x-1', amount: 1_000n }),
    ).rejects.toMatchObject({ status: 400 });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: body.id } });
    expect(o.status).toBe('PENDING');
    expect(await entriesOf(body.id)).toHaveLength(0);
  });

  it('parallel 6 ta to‘lov chaqiruvi: bitta yozilish, bitta jurnal', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await publishedCourse(teacher.user.id);
    const { body } = await order(student, course.id).expect(201);

    const calls = Array.from({ length: 6 }, () =>
      payments.settle({ orderId: body.id, provider: 'MOCK', providerTxnId: `mock-${body.id}`, amount: 350_000n }),
    );
    const results = await Promise.allSettled(calls);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(results.filter((r) => r.status === 'fulfilled' && !r.value.duplicate)).toHaveLength(1);

    expect(await entriesOf(body.id)).toHaveLength(1);
    expect(await prisma.enrollment.count({ where: { orderId: body.id } })).toBe(1);

    // boshqa tranzaksiya ID bilan to'langan buyurtmani qayta "to'lash" ziddiyat
    await expect(
      payments.settle({ orderId: body.id, provider: 'MOCK', providerTxnId: 'boshqa', amount: 350_000n }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('qaytarish: ledger nolga tushadi, kirish yopiladi, qayta sotib olish mumkin', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const admin = await makeUser('ADMIN');
    const course = await publishedCourse(teacher.user.id);
    const { body } = await order(student, course.id).expect(201);
    await request(server()).post(`/payments/mock/${body.id}/pay`).set(student.auth).expect(200);

    // admin buyurtmalar ro'yxati: to'langanlar orasida, boshqalarga yopiq
    await request(server()).get('/admin/orders').set(student.auth).expect(403);
    const paidList = await request(server()).get('/admin/orders?status=PAID').set(admin.auth).expect(200);
    const row = paidList.body.find((o: { id: string }) => o.id === body.id);
    expect(row).toMatchObject({ amount: 350_000, status: 'PAID', course: 'Python asoslari' });
    expect(row.student.phone).toBe(student.user.phone);
    await request(server()).get('/admin/orders?status=BOSHQA').set(admin.auth).expect(400);

    await request(server()).post(`/admin/orders/${body.id}/refund`).set(student.auth).expect(403);
    await request(server()).post(`/admin/orders/${body.id}/refund`).set(admin.auth).expect(200);
    const refunded = await request(server()).get('/admin/orders?status=REFUNDED').set(admin.auth).expect(200);
    expect(refunded.body.map((o: { id: string }) => o.id)).toContain(body.id);
    await request(server()).post(`/admin/orders/${body.id}/refund`).set(admin.auth).expect(409);

    const txs = await entriesOf(body.id);
    expect(txs.map((t) => t.type).sort()).toEqual(['REFUND', 'SALE']);
    const net = txs.flatMap((t) => t.entries).reduce((s, e) => s + e.amount, 0n);
    expect(net).toBe(0n);
    const earnings = await request(server()).get('/teachers/me/earnings').set(teacher.auth).expect(200);
    expect(earnings.body).toMatchObject({ balance: 0, salesCount: 0 });

    await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(403);
    expect(bot.sent.some((m) => /qaytarildi/.test(m.text))).toBe(true);

    // qaytarilgan buyurtma qayta to'lanmaydi, lekin yangi buyurtma mumkin
    await request(server()).post(`/payments/mock/${body.id}/pay`).set(student.auth).expect(409);
    const again = await order(student, course.id).expect(201);
    expect(again.body.id).not.toBe(body.id);
  });
});

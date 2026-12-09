import { mkdtempSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RECEIPTS = mkdtempSync(join(tmpdir(), 'kurshub-sub-receipts-'));
process.env.RECEIPTS_DIR = RECEIPTS;

import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import { MaintenanceService } from './../src/maintenance/maintenance.service.js';
import type { Role } from './../src/generated/prisma/client.js';

const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(300)]);
const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Ustoz tarifini sotib olish (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;
  const sent: string[] = [];

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99897${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name: `Obuna ${role}`, telegramId: String(940_000_000 + seq) } });
    if (role === 'TEACHER') {
      await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `S${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  type U = Awaited<ReturnType<typeof makeUser>>;

  const server = () => app.getHttpServer();
  async function fund(user: U, admin: U, amount: number) {
    const r = await request(server()).post(`/wallet/topups?amount=${amount}`).set(user.auth).set('Content-Type', 'image/jpeg').send(jpeg()).expect(201);
    await request(server()).post(`/admin/topups/${r.body.id}/approve`).set(admin.auth).send({}).expect(200);
  }
  const buy = (u: U, plan: string) => request(server()).post('/teachers/me/subscription').set(u.auth).send({ plan });
  const balance = async (u: U) => (await request(server()).get('/wallet').set(u.auth).expect(200)).body.balance as number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue({ botUsername: 't', enabled: false, sendMessage: async (_c: unknown, text: string) => void sent.push(text) })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    const orders = await prisma.order.findMany({ where: { OR: [{ studentId: { in: ids } }, { course: { teacherId: { in: ids } } }] }, select: { id: true } });
    const topUps = await prisma.topUp.findMany({ where: { userId: { in: ids } }, select: { id: true } });
    const subs = await prisma.subscription.findMany({ where: { teacherId: { in: ids } }, select: { id: true } });
    await prisma.ledgerTransaction.deleteMany({
      where: {
        OR: [
          { orderId: { in: orders.map((o) => o.id) } },
          { topUpId: { in: topUps.map((t) => t.id) } },
          { subscriptionId: { in: subs.map((x) => x.id) } },
        ],
      },
    });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.subscription.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.topUp.deleteMany({ where: { userId: { in: ids } } });
    await prisma.ledgerAccount.deleteMany({ where: { OR: [{ teacherId: { in: ids } }, { userId: { in: ids } }] } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
    rmSync(RECEIPTS, { recursive: true, force: true });
  });

  it('tariflar jadvali ommaviy: narx va komissiya', async () => {
    const res = await request(server()).get('/plans').expect(200);
    expect(res.body).toEqual([
      { plan: 'START', monthlyPrice: 0, marketplaceBps: 2000, teacherLinkBps: 1000, periodDays: 30 },
      { plan: 'PRO', monthlyPrice: 199000, marketplaceBps: 1200, teacherLinkBps: 500, periodDays: 30 },
      { plan: 'BUSINESS', monthlyPrice: 499000, marketplaceBps: 800, teacherLinkBps: 300, periodDays: 30 },
    ]);
  });

  it('faqat ustoz sotib oladi; Start sotib olinmaydi; noto‘g‘ri tarif rad etiladi', async () => {
    const student = await makeUser('STUDENT');
    await buy(student, 'PRO').expect(403);
    await request(server()).post('/teachers/me/subscription').send({ plan: 'PRO' }).expect(401);
    const teacher = await makeUser('TEACHER');
    await buy(teacher, 'START').expect(400);
    await buy(teacher, 'GOLD').expect(400);
    const cur = await request(server()).get('/teachers/me/subscription').set(teacher.auth).expect(200);
    expect(cur.body).toMatchObject({ plan: 'START', planUntil: null, history: [] });
  });

  it('mablag‘ yetmasa 402 va yetmayotgan summa; hech narsa o‘zgarmaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    await fund(teacher, admin, 100_000);
    const res = await buy(teacher, 'PRO').expect(402);
    expect(res.body).toMatchObject({ balance: 100_000, price: 199_000, missing: 99_000 });
    expect(await balance(teacher)).toBe(100_000);
    expect(await prisma.subscription.count({ where: { teacherId: teacher.user.id } })).toBe(0);
  });

  it('sotib olish: balans kamayadi, tarif faollashadi, jurnal balanslangan, xabar boradi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    await fund(teacher, admin, 250_000);
    const res = await buy(teacher, 'PRO').expect(200);
    expect(res.body.plan).toBe('PRO');
    const days = (new Date(res.body.planUntil).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
    expect(await balance(teacher)).toBe(51_000);
    expect(res.body.history).toHaveLength(1);

    const tx = await prisma.ledgerTransaction.findFirstOrThrow({ where: { subscription: { teacherId: teacher.user.id } }, include: { entries: { include: { account: true } } } });
    expect(tx.type).toBe('SUBSCRIPTION');
    expect(tx.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
    expect(tx.entries.map((e) => e.account.type).sort()).toEqual(['PLATFORM_REVENUE', 'USER_WALLET']);
    expect(sent.some((m) => m.includes('Tarif faollashtirildi: PRO'))).toBe(true);
  });

  it('shu tarifni qayta olish muddatni uzaytiradi; yuqoriroqqa o‘tish darhol; pastroqqa o‘tish rad etiladi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    await fund(teacher, admin, 1_000_000);
    const first = (await buy(teacher, 'PRO').expect(200)).body;
    const second = (await buy(teacher, 'PRO').expect(200)).body;
    const gap = new Date(second.planUntil).getTime() - new Date(first.planUntil).getTime();
    expect(gap).toBe(30 * 86_400_000); // oxiridan 30 kun qo'shiladi

    const up = (await buy(teacher, 'BUSINESS').expect(200)).body;
    expect(up.plan).toBe('BUSINESS');
    expect((new Date(up.planUntil).getTime() - Date.now()) / 86_400_000).toBeLessThan(30.1);
    await buy(teacher, 'PRO').expect(409); // BUSINESS faol: pastroqqa o'tib bo'lmaydi
    expect(await balance(teacher)).toBe(1_000_000 - 199_000 * 2 - 499_000);

    const statuses = (await prisma.subscription.findMany({ where: { teacherId: teacher.user.id }, orderBy: { startsAt: 'asc' } })).map((s) => s.status);
    expect(statuses.filter((s) => s === 'CANCELED').length).toBeGreaterThanOrEqual(1);
  });

  it('tarif sotuv komissiyasiga ta’sir qiladi; muddat tugagach Start qaytadi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    const student = await makeUser('STUDENT');
    await fund(teacher, admin, 200_000);
    await fund(student, admin, 100_000);
    await buy(teacher, 'PRO').expect(200);
    const course = await prisma.course.create({ data: { teacherId: teacher.user.id, slug: `sub-${rnd()}-${rnd()}`, title: 'Obuna kursi', price: 100_000n, status: 'PUBLISHED', publishedAt: new Date() } });
    const order = await request(server()).post('/orders').set(student.auth).send({ courseId: course.id, provider: 'BALANCE' }).expect(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.body.id } })).commissionBps).toBe(1200);

    // Muddatni o'tkazib yuboramiz
    await prisma.teacherProfile.update({ where: { userId: teacher.user.id }, data: { planUntil: new Date(Date.now() - 1000) } });
    const cur = await request(server()).get('/teachers/me/subscription').set(teacher.auth).expect(200);
    expect(cur.body.plan).toBe('START');
    expect(await app.get(MaintenanceService).expireSubscriptions(new Date(Date.now() + 31 * 86_400_000))).toBeGreaterThanOrEqual(1);
    expect((await prisma.subscription.findFirstOrThrow({ where: { teacherId: teacher.user.id } })).status).toBe('EXPIRED');

  });

  it('parallel so‘rovlar balansni ikki marta sarflay olmaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    await fund(teacher, admin, 200_000); // bitta Pro uchun yetadi
    const results = await Promise.all(Array.from({ length: 5 }, () => buy(teacher, 'PRO')));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 402)).toHaveLength(4);
    expect(await balance(teacher)).toBe(1_000);
    expect(await prisma.subscription.count({ where: { teacherId: teacher.user.id } })).toBe(1);
  });
});

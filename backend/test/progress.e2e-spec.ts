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
import type { Role } from './../src/generated/prisma/client.js';

class FakeTelegram {
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage() {}
}

let seq = 0;
const phones: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Dars progressi (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let payments: PaymentsService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(new FakeTelegram())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    payments = app.get(PaymentsService);
  });

  afterEach(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    const orders = await prisma.order.findMany({
      where: { OR: [{ studentId: { in: ids } }, { course: { teacherId: { in: ids } } }] },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    await prisma.lessonProgress.deleteMany({ where: { userId: { in: ids } } });
    await prisma.ledgerTransaction.deleteMany({ where: { orderId: { in: orderIds } } });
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

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99896${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(980_000_000 + seq) },
    });
    if (role === 'TEACHER') {
      await prisma.teacherProfile.create({
        data: { userId: user.id, referralCode: `G${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' },
      });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  /** 2 ta dars: video (100 soniya) va matn. O'quvchi sotib olgan. */
  async function setup(buy = true) {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const course = await prisma.course.create({
      data: {
        teacherId: teacher.user.id,
        slug: `pr-${rnd()}-${rnd()}`,
        title: 'Kurs',
        price: 100_000n,
        status: 'PUBLISHED',
        modules: {
          create: {
            title: 'Modul',
            position: 0,
            lessons: {
              create: [
                { title: 'Video', position: 0, type: 'VIDEO', durationSec: 100 },
                { title: 'Matn', position: 1, type: 'TEXT', content: 'matn' },
              ],
            },
          },
        },
      },
      include: { modules: { include: { lessons: { orderBy: { position: 'asc' } } } } },
    });
    if (buy) {
      const order = await prisma.order.create({
        data: { studentId: student.user.id, courseId: course.id, amount: 100_000n, provider: 'MOCK', commissionBps: 2000 },
      });
      await payments.settle({ orderId: order.id, provider: 'MOCK', providerTxnId: `mock-${order.id}`, amount: 100_000n });
    }
    const [video, text] = course.modules[0].lessons;
    return { teacher, student, course, video, text };
  }

  const put = (u: { auth: Record<string, string> }, lessonId: string, body: object) =>
    request(server()).put(`/learn/lessons/${lessonId}/progress`).set(u.auth).send(body);

  it('video: 90% ko‘rilsa tugatilgan hisoblanadi, ko‘rilgan soniya kamaymaydi', async () => {
    const { student, video } = await setup();

    const a = await put(student, video.id, { watchedSec: 30 }).expect(200);
    expect(a.body).toMatchObject({ watchedSec: 30, completed: false });
    expect(a.body.course).toEqual({ completedLessons: 0, totalLessons: 2, percent: 0 });

    // kechikkan (eski) so'rov pastroq qiymat yozmaydi
    const stale = await put(student, video.id, { watchedSec: 10 }).expect(200);
    expect(stale.body.watchedSec).toBe(30);

    const done = await put(student, video.id, { watchedSec: 95 }).expect(200);
    expect(done.body).toMatchObject({ watchedSec: 95, completed: true });
    expect(done.body.course).toEqual({ completedLessons: 1, totalLessons: 2, percent: 50 });

    // tugatilgan belgisi qaytmaydi
    const again = await put(student, video.id, { watchedSec: 5 }).expect(200);
    expect(again.body).toMatchObject({ watchedSec: 95, completed: true });

    // davomiylikdan oshgan qiymat kesiladi
    const over = await put(student, video.id, { watchedSec: 5000 }).expect(200);
    expect(over.body.watchedSec).toBe(100);
  });

  it('hamma dars tugatilsa kurs tugaydi; ro‘yxat va mazmunda progress ko‘rinadi', async () => {
    const { student, video, text, course } = await setup();
    await put(student, video.id, { watchedSec: 100 }).expect(200);
    let mine = await request(server()).get('/my/courses').set(student.auth).expect(200);
    expect(mine.body[0].completedAt).toBeNull();
    expect(mine.body[0].progress).toMatchObject({ percent: 50 });

    const last = await put(student, text.id, { watchedSec: 0, completed: true }).expect(200);
    expect(last.body.course).toEqual({ completedLessons: 2, totalLessons: 2, percent: 100 });

    mine = await request(server()).get('/my/courses').set(student.auth).expect(200);
    expect(mine.body[0].completedAt).not.toBeNull();
    expect(mine.body[0].progress.percent).toBe(100);

    const content = await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(200);
    expect(content.body.progress).toMatchObject({ percent: 100 });
    expect(content.body.modules[0].lessons[0].progress).toEqual({ watchedSec: 100, completed: true });
  });

  it('parallel so‘rovlar eng katta qiymatni qoldiradi', async () => {
    const { student, video } = await setup();
    await Promise.all([10, 80, 40, 60, 20].map((s) => put(student, video.id, { watchedSec: s }).expect(200)));
    const row = await prisma.lessonProgress.findUniqueOrThrow({
      where: { userId_lessonId: { userId: student.user.id, lessonId: video.id } },
    });
    expect(row.watchedSec).toBe(80);
  });

  it('sotib olmagan foydalanuvchi progress yoza olmaydi', async () => {
    const { video, teacher } = await setup();
    const stranger = await makeUser('STUDENT');
    await put(stranger, video.id, { watchedSec: 10 }).expect(403);
    await put(teacher, video.id, { watchedSec: 10 }).expect(403); // ustoz o'z kursida o'quvchi emas
    await request(server()).put(`/learn/lessons/${video.id}/progress`).send({ watchedSec: 1 }).expect(401);
  });

  it('noto‘g‘ri kirishlar: yo‘q dars 404, noto‘g‘ri qiymat 400', async () => {
    const { student, video } = await setup();
    await put(student, '00000000-0000-4000-8000-000000000000', { watchedSec: 1 }).expect(404);
    await put(student, video.id, { watchedSec: -1 }).expect(400);
    await put(student, video.id, { watchedSec: 1.5 }).expect(400);
    await put(student, video.id, {}).expect(400);
  });

  it('ustoz o‘z kursini ko‘radi, lekin progress yo‘q (null)', async () => {
    const { teacher, course } = await setup();
    const res = await request(server()).get(`/learn/courses/${course.id}`).set(teacher.auth).expect(200);
    expect(res.body.progress).toBeNull();
    expect(res.body.modules[0].lessons[0].progress).toBeNull();
  });
});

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

const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Sharhlar va reyting (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;

  async function makeUser(role: Role, name = `Sharh ${role}`) {
    seq += 1;
    const phone = `+99896${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name, telegramId: String(930_000_000 + seq) } });
    if (role === 'TEACHER') {
      await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `R${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  type U = Awaited<ReturnType<typeof makeUser>>;
  const server = () => app.getHttpServer();

  async function setup() {
    const teacher = await makeUser('TEACHER');
    const course = await prisma.course.create({ data: { teacherId: teacher.user.id, slug: `rv-${rnd()}-${rnd()}`, title: 'Sharh kursi', price: 100_000n, status: 'PUBLISHED', publishedAt: new Date() } });
    return { teacher, course };
  }
  const enroll = (u: U, courseId: string) => prisma.enrollment.create({ data: { userId: u.user.id, courseId } });
  const put = (u: U, courseId: string, body: object) => request(server()).put(`/my/reviews/${courseId}`).set(u.auth).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue({ botUsername: 't', enabled: false, sendMessage: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.review.deleteMany({ where: { userId: { in: ids } } });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('faqat kursga yozilgan o‘quvchi sharh yozadi; ustoz o‘z kursiga yozolmaydi', async () => {
    const { teacher, course } = await setup();
    const stranger = await makeUser('STUDENT');
    await put(stranger, course.id, { rating: 5 }).expect(403);
    await request(server()).put(`/my/reviews/${course.id}`).send({ rating: 5 }).expect(401);
    expect((await request(server()).get(`/my/reviews/${course.id}`).set(stranger.auth).expect(200)).body).toEqual({ canReview: false, review: null });
    await enroll(teacher, course.id);
    await put(teacher, course.id, { rating: 5 }).expect(409);
  });

  it('baho 1–5, izoh ≤ 1000 belgi; qayta yuborilsa yangilanadi (bitta sharh)', async () => {
    const { course } = await setup();
    const s = await makeUser('STUDENT');
    await enroll(s, course.id);
    for (const bad of [0, 6, 3.5, '5', null]) await put(s, course.id, { rating: bad }).expect(400);
    await put(s, course.id, { rating: 4, comment: 'x'.repeat(1001) }).expect(400);

    await put(s, course.id, { rating: 4, comment: '  Yaxshi kurs  ' }).expect(200);
    const again = await put(s, course.id, { rating: 5, comment: '' }).expect(200);
    expect(again.body).toMatchObject({ rating: 5, comment: null });
    expect(await prisma.review.count({ where: { courseId: course.id } })).toBe(1);
    expect((await request(server()).get(`/my/reviews/${course.id}`).set(s.auth).expect(200)).body).toMatchObject({ canReview: true, review: { rating: 5 } });
  });

  it('katalogda reyting: o‘rtacha va soni; ommaviy ro‘yxatda faqat ism, yashirilgan sharh ko‘rinmaydi', async () => {
    const { course } = await setup();
    const a = await makeUser('STUDENT', 'Aziz Karimov');
    const b = await makeUser('STUDENT', 'Dilnoza');
    const c = await makeUser('STUDENT');
    for (const u of [a, b, c]) await enroll(u, course.id);
    await put(a, course.id, { rating: 5, comment: 'Zo‘r' }).expect(200);
    await put(b, course.id, { rating: 4 }).expect(200);
    await put(c, course.id, { rating: 1, comment: 'Reklama <b>spam</b>' }).expect(200);

    let detail = (await request(server()).get(`/catalog/courses/${course.slug}`).expect(200)).body;
    expect(detail.rating).toEqual({ average: 3.3, count: 3 });

    const list = (await request(server()).get(`/catalog/courses/${course.slug}/reviews`).expect(200)).body;
    expect(list.items).toHaveLength(3);
    expect(list.items.map((r: { author: string }) => r.author).sort()).toEqual(['Aziz', 'Dilnoza', 'Sharh']);
    expect(JSON.stringify(list)).not.toContain('Karimov');
    expect(JSON.stringify(list)).not.toContain('+998');

    // Admin spamni yashiradi: ko'rinmaydi va reytingga kirmaydi
    const admin = await makeUser('ADMIN');
    const spam = list.items.find((r: { comment: string }) => r.comment?.includes('spam'));
    await request(server()).post(`/admin/reviews/${spam.id}/hide`).set(a.auth).expect(403);
    await request(server()).post(`/admin/reviews/${spam.id}/hide`).set(admin.auth).expect(200);
    detail = (await request(server()).get(`/catalog/courses/${course.slug}`).expect(200)).body;
    expect(detail.rating).toEqual({ average: 4.5, count: 2 });
    expect((await request(server()).get(`/catalog/courses/${course.slug}/reviews`).expect(200)).body.items).toHaveLength(2);
    const hiddenList = (await request(server()).get('/admin/reviews?hidden=true').set(admin.auth).expect(200)).body as { id: string }[];
    expect(hiddenList.some((r) => r.id === spam.id)).toBe(true);
    await request(server()).post(`/admin/reviews/${spam.id}/unhide`).set(admin.auth).expect(200);
    expect((await request(server()).get(`/catalog/courses/${course.slug}`).expect(200)).body.rating.count).toBe(3);

    // Katalog ro'yxatida ham reyting bor
    const cat = (await request(server()).get(`/catalog/courses?q=${encodeURIComponent('Sharh kursi')}&limit=50`).expect(200)).body;
    expect(cat.items.find((i: { id: string }) => i.id === course.id).rating).toEqual({ average: 3.3, count: 3 });
  });

  it('sharhsiz kurs: reyting yo‘q; sahifalash cursor bilan; o‘chirish ishlaydi', async () => {
    const { course } = await setup();
    expect((await request(server()).get(`/catalog/courses/${course.slug}`).expect(200)).body.rating).toEqual({ average: null, count: 0 });
    const users: U[] = [];
    for (let i = 0; i < 3; i++) {
      const u = await makeUser('STUDENT');
      await enroll(u, course.id);
      await put(u, course.id, { rating: 3 }).expect(200);
      users.push(u);
    }
    const p1 = (await request(server()).get(`/catalog/courses/${course.slug}/reviews?limit=2`).expect(200)).body;
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBeTruthy();
    const p2 = (await request(server()).get(`/catalog/courses/${course.slug}/reviews?limit=2&cursor=${p1.nextCursor}`).expect(200)).body;
    expect(p2.items).toHaveLength(1);
    expect(p2.nextCursor).toBeNull();

    await request(server()).delete(`/my/reviews/${course.id}`).set(users[0]!.auth).expect(200);
    expect((await request(server()).get(`/catalog/courses/${course.slug}`).expect(200)).body.rating.count).toBe(2);
    await request(server()).get('/catalog/courses/yoq-slug-xyz/reviews').expect(404);
  });
});

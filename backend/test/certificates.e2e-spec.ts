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

describe('Sertifikatlar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;
  const sent: string[] = [];

  async function makeUser(role: Role, name: string | null = `Sert ${role}`) {
    seq += 1;
    const phone = `+99893${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name, telegramId: String(900_000_000 + seq) } });
    if (role === 'TEACHER') await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `C${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  type U = Awaited<ReturnType<typeof makeUser>>;
  const server = () => app.getHttpServer();

  async function setup(lessons = 2) {
    const teacher = await makeUser('TEACHER', 'Ustoz Karim');
    const course = await prisma.course.create({ data: { teacherId: teacher.user.id, slug: `ct-${rnd()}-${rnd()}`, title: 'Sertifikatli kurs', price: 100_000n, status: 'PUBLISHED', publishedAt: new Date() } });
    const module = await prisma.module.create({ data: { courseId: course.id, title: 'Modul', position: 1 } });
    const ls = [];
    for (let i = 1; i <= lessons; i++) ls.push(await prisma.lesson.create({ data: { moduleId: module.id, title: `Dars ${i}`, type: 'TEXT', position: i, content: 'matn' } }));
    return { teacher, course, ls };
  }
  const enroll = (u: U, courseId: string) => prisma.enrollment.create({ data: { userId: u.user.id, courseId } });
  const done = (u: U, lessonId: string) => request(server()).put(`/learn/lessons/${lessonId}/progress`).set(u.auth).send({ watchedSec: 0, completed: true });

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
    await prisma.lessonProgress.deleteMany({ where: { userId: { in: ids } } });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } }); // sertifikat cascade
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('kurs tugagach sertifikat beriladi (bitta marta); tugamaguncha yo‘q', async () => {
    const { course, ls } = await setup(2);
    const s = await makeUser('STUDENT', 'Dilnoza Karimova');
    await enroll(s, course.id);
    await done(s, ls[0]!.id).expect(200);
    expect((await request(server()).get('/my/certificates').set(s.auth).expect(200)).body).toEqual([]);

    await done(s, ls[1]!.id).expect(200);
    const list = (await request(server()).get('/my/certificates').set(s.auth).expect(200)).body as { code: string; courseTitle: string }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ courseTitle: 'Sertifikatli kurs' });
    expect(list[0]!.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(sent.some((m) => m.includes('Sertifikatingiz tayyor'))).toBe(true);

    await done(s, ls[1]!.id).expect(200); // qayta belgilash yangisini bermaydi
    expect(await prisma.certificate.count({ where: { userId: s.user.id } })).toBe(1);

    const mine = (await request(server()).get('/my/courses').set(s.auth).expect(200)).body as { certificateCode: string | null }[];
    expect(mine[0]!.certificateCode).toBe(list[0]!.code);
    expect((await request(server()).get(`/learn/courses/${course.id}`).set(s.auth).expect(200)).body.certificateCode).toBe(list[0]!.code);
  });

  it('ommaviy tekshiruv: kod (kichik harf/defissiz ham) bilan; faqat sertifikat ma’lumotlari; noto‘g‘ri kod 404', async () => {
    const { course, ls } = await setup(1);
    const s = await makeUser('STUDENT', 'Aziza Yusupova');
    await enroll(s, course.id);
    await done(s, ls[0]!.id).expect(200);
    const code = (await prisma.certificate.findFirstOrThrow({ where: { userId: s.user.id } })).code;

    const res = await request(server()).get(`/certificates/${code}`).expect(200); // kirishsiz
    expect(res.body).toMatchObject({ code, studentName: 'Aziza Yusupova', courseTitle: 'Sertifikatli kurs', teacherName: 'Ustoz Karim', courseSlug: course.slug });
    expect(JSON.stringify(res.body)).not.toMatch(/\+998|userId|enrollment/);
    await request(server()).get(`/certificates/${code.toLowerCase().replace(/-/g, '')}`).expect(200);
    for (const bad of ['AAAA-BBBB-CCCC', 'xyz', '..%2F..%2Fetc', 'A'.repeat(300)]) await request(server()).get(`/certificates/${bad}`).expect(404);
  });

  it('ism o‘zgarsa sertifikatdagi ism ham yangilanadi; ismsiz foydalanuvchiga standart nom', async () => {
    const { course, ls } = await setup(1);
    const s = await makeUser('STUDENT', null);
    await enroll(s, course.id);
    await done(s, ls[0]!.id).expect(200);
    const code = (await prisma.certificate.findFirstOrThrow({ where: { userId: s.user.id } })).code;
    expect((await request(server()).get(`/certificates/${code}`).expect(200)).body.studentName).toBe('O‘quvchi');
    await request(server()).patch('/me').set(s.auth).send({ name: 'Bekzod Aliyev' }).expect(200);
    expect((await request(server()).get(`/certificates/${code}`).expect(200)).body.studentName).toBe('Bekzod Aliyev');
  });

  it('o‘quvchi faqat o‘z sertifikatlarini ko‘radi; kirishsiz ro‘yxat yo‘q', async () => {
    const { course, ls } = await setup(1);
    const a = await makeUser('STUDENT');
    const b = await makeUser('STUDENT');
    await enroll(a, course.id);
    await done(a, ls[0]!.id).expect(200);
    expect((await request(server()).get('/my/certificates').set(b.auth).expect(200)).body).toEqual([]);
    await request(server()).get('/my/certificates').expect(401);
  });

  it('to‘lov qaytarilsa (yozilish o‘chsa) sertifikat ham yo‘qoladi', async () => {
    const { course, ls } = await setup(1);
    const s = await makeUser('STUDENT');
    const enr = await enroll(s, course.id);
    await done(s, ls[0]!.id).expect(200);
    const code = (await prisma.certificate.findFirstOrThrow({ where: { userId: s.user.id } })).code;
    await prisma.lessonProgress.deleteMany({ where: { userId: s.user.id } });
    await prisma.enrollment.delete({ where: { id: enr.id } });
    await request(server()).get(`/certificates/${code}`).expect(404);
  });
});

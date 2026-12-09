import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import type { Role, TeacherStatus } from './../src/generated/prisma/client.js';

describe('Profil tahriri (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;

  async function makeUser(role: Role, teacher?: TeacherStatus) {
    seq += 1;
    const phone = `+99895${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name: 'Eski ism', telegramId: String(920_000_000 + seq) } });
    if (teacher) await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `P${seq}${Math.random().toString(36).slice(2, 6)}`.toUpperCase().slice(0, 8), status: teacher, bio: 'Eski tanishtiruv matni yetarlicha uzun' } });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  const server = () => app.getHttpServer();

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
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('ism o‘zgaradi; telefon va rol o‘zgarmaydi; kirishsiz 401', async () => {
    const u = await makeUser('STUDENT');
    await request(server()).patch('/me').send({ name: 'Ali' }).expect(401);
    const res = await request(server()).patch('/me').set(u.auth).send({ name: '  Gulnora Karimova  ' }).expect(200);
    expect(res.body.name).toBe('Gulnora Karimova');
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.user.id } });
    expect(after.role).toBe('STUDENT');
    expect(after.phone).toBe(u.user.phone);
    expect((await request(server()).get('/me').set(u.auth).expect(200)).body.name).toBe('Gulnora Karimova');
    await request(server()).patch('/me').set(u.auth).send({ name: 'Oʻktam G‘ofurov' }).expect(200); // oʻzbek harflari
  });

  it('noto‘g‘ri ismlar rad etiladi (HTML, juda qisqa/uzun, raqam)', async () => {
    const u = await makeUser('STUDENT');
    for (const name of ['<script>alert(1)</script>', 'A', 'x'.repeat(61), '12345', '', '   ', 'Ali<b>', 'Ali\nVali']) {
      await request(server()).patch('/me').set(u.auth).send({ name }).expect(400);
    }
    await request(server()).patch('/me').set(u.auth).send({}).expect(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.user.id } })).name).toBe('Eski ism');
  });

  it('tasdiqlangan ustoz tanishtiruvini yangilaydi; boshqalar yangilay olmaydi', async () => {
    const t = await makeUser('TEACHER', 'APPROVED');
    const res = await request(server()).patch('/teachers/me').set(t.auth).send({ bio: '  Yangi tanishtiruv: 10 yillik tajriba bilan dars beraman.  ' }).expect(200);
    expect(res.body.bio).toBe('Yangi tanishtiruv: 10 yillik tajriba bilan dars beraman.');
    await request(server()).patch('/teachers/me').set(t.auth).send({ bio: 'qisqa' }).expect(400);

    const student = await makeUser('STUDENT');
    await request(server()).patch('/teachers/me').set(student.auth).send({ bio: 'Men ustoz emasman, lekin yozib ko‘raman shunday.' }).expect(404);

    // Kutilayotgan ariza matni shu yo'l bilan o'zgarmaydi
    const pending = await makeUser('STUDENT', 'PENDING');
    await request(server()).patch('/teachers/me').set(pending.auth).send({ bio: 'Ariza matnini aylanib o‘tib o‘zgartirmoqchiman.' }).expect(404);
    expect((await prisma.teacherProfile.findUniqueOrThrow({ where: { userId: pending.user.id } })).bio).toContain('Eski');
  });
});

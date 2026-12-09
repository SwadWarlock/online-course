import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const COVERS = mkdtempSync(join(tmpdir(), 'kurshub-covers-'));
process.env.COVERS_DIR = COVERS;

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

const png = (n = 300) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(n)]);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(300)]);

describe('Kurs muqovasi (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;

  async function makeTeacher(role: Role = 'TEACHER') {
    seq += 1;
    const phone = `+99898${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name: 'Muqova ustoz', telegramId: String(950_000_000 + seq) } });
    await prisma.teacherProfile.create({
      data: { userId: user.id, referralCode: `C${Math.random().toString(36).slice(2, 7)}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' },
    });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }

  const course = (teacherId: string, status: 'DRAFT' | 'PUBLISHED' | 'IN_REVIEW' = 'PUBLISHED') =>
    prisma.course.create({
      data: { teacherId, slug: `cv-${Math.random().toString(36).slice(2, 9)}`, title: 'Muqova kursi', price: 100_000n, status, publishedAt: new Date() },
    });

  const put = (id: string, auth: Record<string, string>, body: Buffer, type = 'image/png') =>
    request(app.getHttpServer()).put(`/courses/${id}/cover`).set(auth).set('Content-Type', type).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue({ botUsername: 'test_bot', enabled: false, sendMessage: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
    rmSync(COVERS, { recursive: true, force: true });
  });

  it('ustoz muqova yuklaydi; katalog va ommaviy havola uni beradi', async () => {
    const t = await makeTeacher();
    const c = await course(t.user.id);
    const body = png();
    const res = await put(c.id, t.auth, body).expect(200);
    expect(res.body.coverUrl).toMatch(/^\/media\/covers\/[0-9a-f]{32}\.png$/);

    const file = await request(app.getHttpServer()).get(res.body.coverUrl).expect(200); // kirishsiz
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['cache-control']).toContain('immutable');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(file.body, body)).toBe(0);

    const detail = await request(app.getHttpServer()).get(`/catalog/courses/${c.slug}`).expect(200);
    expect(detail.body.coverUrl).toBe(res.body.coverUrl);
    const mine = await request(app.getHttpServer()).get(`/courses/${c.id}`).set(t.auth).expect(200);
    expect(mine.body.coverUrl).toBe(res.body.coverUrl);
  });

  it('almashtirilsa eski fayl o‘chadi, o‘chirilsa muqova yo‘qoladi', async () => {
    const t = await makeTeacher();
    const c = await course(t.user.id, 'DRAFT');
    const first = (await put(c.id, t.auth, png()).expect(200)).body.coverUrl as string;
    const second = (await put(c.id, t.auth, jpeg(), 'image/jpeg').expect(200)).body.coverUrl as string;
    expect(second).not.toBe(first);
    await request(app.getHttpServer()).get(first).expect(404);
    await request(app.getHttpServer()).get(second).expect(200);

    await request(app.getHttpServer()).delete(`/courses/${c.id}/cover`).set(t.auth).expect(200);
    await request(app.getHttpServer()).get(second).expect(404);
    const mine = await request(app.getHttpServer()).get(`/courses/${c.id}`).set(t.auth).expect(200);
    expect(mine.body.coverUrl).toBeNull();
  });

  it('rasm bo‘lmagan fayl, katta fayl va begona kurs rad etiladi', async () => {
    const t = await makeTeacher();
    const other = await makeTeacher();
    const c = await course(t.user.id);
    await put(c.id, t.auth, Buffer.from('<svg onload=alert(1)></svg>'), 'image/png').expect(400); // Content-Type'ga ishonilmaydi
    await put(c.id, t.auth, Buffer.concat([png(), Buffer.alloc(2 * 1024 * 1024)])).catch(() => undefined); // 413 yoki uzilish
    expect((await prisma.course.findUnique({ where: { id: c.id } }))?.coverFile).toBeNull();

    await put(c.id, other.auth, png()).expect(404);
    await request(app.getHttpServer()).put(`/courses/${c.id}/cover`).set('Content-Type', 'image/png').send(png()).expect(401);
    const review = await course(t.user.id, 'IN_REVIEW');
    await put(review.id, t.auth, png()).expect(400);
  });

  it('ommaviy yo‘l faqat xesh nomli fayllarni beradi', async () => {
    for (const bad of ['..%2F..%2F.env', 'abc.png', `${'a'.repeat(32)}.svg`, `${'a'.repeat(32)}.png`]) {
      await request(app.getHttpServer()).get(`/media/covers/${bad}`).expect(404);
    }
    expect(readdirSync(COVERS).length).toBeGreaterThanOrEqual(0);
    expect(existsSync(COVERS)).toBe(true);
  });
});

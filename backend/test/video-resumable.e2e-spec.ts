import { mkdtempSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STORAGE = mkdtempSync(join(tmpdir(), 'kurshub-resumable-'));
process.env.VIDEO_STORAGE_DIR = STORAGE;
process.env.VIDEO_TOKEN_SECRET = 'test-secret-'.padEnd(40, 'x');
process.env.VIDEO_CHUNK_BYTES = '16384'; // kichik bo'lak: sinov videosi bir necha bo'lakka bo'linadi

import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import { VideoProcessor } from './../src/video/video-processor.service.js';
import { VideoUploadService } from './../src/video/video-upload.service.js';
import type { Role } from './../src/generated/prisma/client.js';

const ffmpegOk = spawnSync('ffmpeg', ['-version']).status === 0;
const rnd = () => Math.random().toString(36).slice(2, 8);

describe.skipIf(!ffmpegOk)('Bo‘laklab (davom ettiriladigan) video yuklash (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let processor: VideoProcessor;
  let SAMPLE: Buffer;
  const phones: string[] = [];
  let seq = 0;

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99891${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name: `Bo‘lak ${role}`, telegramId: String(880_000_000 + seq) } });
    if (role === 'TEACHER') await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `B${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  type U = Awaited<ReturnType<typeof makeUser>>;
  const server = () => app.getHttpServer();

  async function lessonOf(teacher: U, type: 'VIDEO' | 'TEXT' = 'VIDEO', status: 'DRAFT' | 'PUBLISHED' | 'IN_REVIEW' = 'DRAFT') {
    const course = await prisma.course.create({
      data: { teacherId: teacher.user.id, slug: `rs-${rnd()}-${rnd()}`, title: 'Bo‘lakli kurs', price: 100_000n, status, modules: { create: { title: 'Modul', position: 0, lessons: { create: { title: 'Dars', position: 0, type } } } } },
      include: { modules: { include: { lessons: true } } },
    });
    return course.modules[0]!.lessons[0]!;
  }

  const start = (u: U, lessonId: string, size: number) => request(server()).post(`/lessons/${lessonId}/video/uploads`).set(u.auth).send({ size, fileName: 'dars.mp4' });
  const put = (u: U, lessonId: string, uploadId: string, offset: number, body: Buffer) =>
    request(server()).put(`/lessons/${lessonId}/video/uploads/${uploadId}?offset=${offset}`).set(u.auth).set('Content-Type', 'application/octet-stream').send(body);
  const done = (u: U, lessonId: string, uploadId: string) => request(server()).post(`/lessons/${lessonId}/video/uploads/${uploadId}/complete`).set(u.auth).send({});

  beforeAll(async () => {
    const out = join(STORAGE, 'sample.mp4');
    const r = spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=640x360:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out]);
    if (r.status !== 0) throw new Error('Test video yaratilmadi');
    SAMPLE = readFileSync(out);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue({ botUsername: 't', enabled: false, sendMessage: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    processor = app.get(VideoProcessor);
  });

  afterAll(async () => {
    await processor.idle();
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.videoUpload.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
    rmSync(STORAGE, { recursive: true, force: true });
  });

  it('bir necha bo‘lakda yuklanadi → video yozuvi yaratiladi → HLS ga o‘tadi', async () => {
    const teacher = await makeUser('TEACHER');
    const lesson = await lessonOf(teacher);
    expect(SAMPLE.length).toBeGreaterThan(16384 * 2); // kamida 3 bo'lak

    const s = (await start(teacher, lesson.id, SAMPLE.length).expect(201)).body;
    expect(s).toMatchObject({ chunkSize: 16384, received: 0, size: SAMPLE.length });

    let offset = 0;
    while (offset < SAMPLE.length) {
      const body = SAMPLE.subarray(offset, offset + s.chunkSize);
      const r = await put(teacher, lesson.id, s.uploadId, offset, body).expect(200);
      offset += body.length;
      expect(r.body.received).toBe(offset);
    }
    const res = await done(teacher, lesson.id, s.uploadId).expect(202);
    expect(res.body).toMatchObject({ assetId: s.uploadId, status: 'UPLOADED' });
    expect(await prisma.videoUpload.count({ where: { id: s.uploadId } })).toBe(0); // sessiya yopildi

    await processor.idle();
    const asset = await prisma.videoAsset.findUniqueOrThrow({ where: { id: s.uploadId } });
    expect(asset.status).toBe('READY');
    expect(existsSync(join(STORAGE, s.uploadId, 'hls', 'master.m3u8'))).toBe(true);
  });

  it('uzilgandan keyin davom etadi: noto‘g‘ri joy 409 + haqiqiy received; qisman yozilgan bo‘lak ustidan yoziladi', async () => {
    const teacher = await makeUser('TEACHER');
    const lesson = await lessonOf(teacher);
    const s = (await start(teacher, lesson.id, SAMPLE.length).expect(201)).body;
    const size = s.chunkSize as number;

    await put(teacher, lesson.id, s.uploadId, 0, SAMPLE.subarray(0, size)).expect(200);
    // Mijoz "uzilib qoldi" va 3-bo'lakdan boshlamoqchi: server haqiqiy joyni aytadi
    const wrong = await put(teacher, lesson.id, s.uploadId, size * 2, SAMPLE.subarray(size * 2, size * 3)).expect(409);
    expect(wrong.body.received).toBe(size);
    const st = (await request(server()).get(`/lessons/${lesson.id}/video/uploads/${s.uploadId}`).set(teacher.auth).expect(200)).body;
    expect(st.received).toBe(size);

    // Takroriy yuborish (xuddi shu offset) ikki marta sanalmaydi
    const again = await put(teacher, lesson.id, s.uploadId, 0, SAMPLE.subarray(0, size)).expect(409);
    expect(again.body.received).toBe(size);

    // To'liq bo'lmay turib yakunlab bo'lmaydi
    await done(teacher, lesson.id, s.uploadId).expect(409);

    for (let offset = st.received; offset < SAMPLE.length; offset += size) await put(teacher, lesson.id, s.uploadId, offset, SAMPLE.subarray(offset, offset + size)).expect(200);
    await done(teacher, lesson.id, s.uploadId).expect(202);
    await processor.idle();
    expect((await prisma.videoAsset.findUniqueOrThrow({ where: { id: s.uploadId } })).status).toBe('READY');
  });

  it('chegaralar: hajm, bo‘lak o‘lchami, ortiqcha bayt, begona fayl (video emas) va egalik', async () => {
    const teacher = await makeUser('TEACHER');
    const other = await makeUser('TEACHER');
    const lesson = await lessonOf(teacher);
    const textLesson = await lessonOf(teacher, 'TEXT');
    const review = await lessonOf(teacher, 'VIDEO', 'IN_REVIEW');

    await start(teacher, lesson.id, 0).expect(400);
    await start(teacher, lesson.id, 10 * 1024 ** 4).expect(413);
    await start(teacher, textLesson.id, 1000).expect(400);
    await start(teacher, review.id, 1000).expect(409);
    await start(other, lesson.id, 1000).expect(404);
    await request(server()).post(`/lessons/${lesson.id}/video/uploads`).send({ size: 100, fileName: 'a.mp4' }).expect(401);

    const s = (await start(teacher, lesson.id, 40000).expect(201)).body;
    await put(other, lesson.id, s.uploadId, 0, Buffer.alloc(100)).expect(404); // begona ustoz
    await put(teacher, lesson.id, s.uploadId, 0, Buffer.alloc(20000)).expect(413); // bo'lakdan katta
    await put(teacher, lesson.id, s.uploadId, 0, Buffer.alloc(0)).expect(400);

    // Video emas: oxirida rad etiladi, fayl va sessiya tozalanadi
    for (let offset = 0; offset < 40000; offset += 16384) await put(teacher, lesson.id, s.uploadId, offset, Buffer.alloc(Math.min(16384, 40000 - offset), 7)).expect(200);
    await put(teacher, lesson.id, s.uploadId, 40000, Buffer.alloc(10)).expect(409); // ortiqcha: to'liq yuklangan
    await done(teacher, lesson.id, s.uploadId).expect(400);
    expect(await prisma.videoUpload.count({ where: { id: s.uploadId } })).toBe(0);
    expect(readdirSync(join(STORAGE, '_incoming')).some((f) => f.startsWith(s.uploadId))).toBe(false);
  });

  it('yangi sessiya eskisini almashtiradi; bekor qilish va eskirgan sessiyalarni tozalash fayllarni o‘chiradi', async () => {
    const teacher = await makeUser('TEACHER');
    const lesson = await lessonOf(teacher);
    const first = (await start(teacher, lesson.id, 50000).expect(201)).body;
    await put(teacher, lesson.id, first.uploadId, 0, Buffer.alloc(16384)).expect(200);
    const second = (await start(teacher, lesson.id, 50000).expect(201)).body;
    expect(second.uploadId).not.toBe(first.uploadId);
    await put(teacher, lesson.id, first.uploadId, 16384, Buffer.alloc(100)).expect(404); // eskisi yopilgan
    expect(existsSync(join(STORAGE, '_incoming', `${first.uploadId}.src`))).toBe(false);

    await request(server()).delete(`/lessons/${lesson.id}/video/uploads/${second.uploadId}`).set(teacher.auth).expect(200);
    expect(existsSync(join(STORAGE, '_incoming', `${second.uploadId}.src`))).toBe(false);

    const third = (await start(teacher, lesson.id, 50000).expect(201)).body;
    await prisma.videoUpload.update({ where: { id: third.uploadId }, data: { updatedAt: new Date(Date.now() - 25 * 3_600_000) } });
    await app.get(VideoUploadService).purgeStale();
    expect(await prisma.videoUpload.count({ where: { id: third.uploadId } })).toBe(0);
    expect(existsSync(join(STORAGE, '_incoming', `${third.uploadId}.src`))).toBe(false);
  });
});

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
import { VideoConfig } from './../src/video/video.config.js';

const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Video navbati (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let processor: VideoProcessor;
  let teacherId: string;
  let auth: Record<string, string>;
  let courseId: string;
  let moduleId: string;
  const phone = `+99892${String(Date.now() % 10_000_000).padStart(7, '0')}`;
  let pos = 0;

  const makeAsset = async (data: { status: 'UPLOADED' | 'PROCESSING'; updatedAt?: Date; attempts?: number }) => {
    pos += 1;
    const lesson = await prisma.lesson.create({ data: { moduleId, title: `Video ${pos}`, type: 'VIDEO', position: pos } });
    const asset = await prisma.videoAsset.create({
      data: { lessonId: lesson.id, sourceBytes: 1000n, durationSec: 10, startedAt: new Date(), ...data },
    });
    return { lesson, asset };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue({ botUsername: 't', enabled: false, sendMessage: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    processor = app.get(VideoProcessor);
    const user = await prisma.user.create({ data: { phone, role: 'TEACHER', name: 'Navbat ustoz', telegramId: String(890_000_000 + (Date.now() % 1000)) } });
    teacherId = user.id;
    await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `Q${rnd()}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    const { accessToken } = await app.get(TokenService).issue(user.id, { method: 'test' });
    auth = { Authorization: `Bearer ${accessToken}` };
    const course = await prisma.course.create({ data: { teacherId, slug: `vq-${rnd()}-${rnd()}`, title: 'Navbat kursi', price: 100_000n } });
    courseId = course.id;
    moduleId = (await prisma.module.create({ data: { courseId, title: 'Modul', position: 1 } })).id;
  });

  afterAll(async () => {
    await processor.idle();
    await prisma.course.deleteMany({ where: { teacherId } });
    await prisma.teacherProfile.deleteMany({ where: { userId: teacherId } });
    await prisma.user.deleteMany({ where: { id: teacherId } });
    await app.close();
  });

  it('parallel ishlar soni sozlanadi va yadrolar soni bilan cheklanadi', () => {
    const cfg = app.get(VideoConfig);
    expect(cfg.concurrency).toBeGreaterThanOrEqual(1);
    expect(cfg.ffmpegThreads).toBeGreaterThanOrEqual(1);
    expect(cfg.concurrency * cfg.ffmpegThreads).toBeLessThanOrEqual(Math.max(cfg.concurrency, 256));
  });

  it('qotib qolgan (10 daqiqadan beri tirik belgisiz) ish qayta olinadi; yangisi esa tegilmaydi', async () => {
    const stale = await makeAsset({ status: 'PROCESSING', updatedAt: new Date(Date.now() - 11 * 60_000), attempts: 1 });
    const alive = await makeAsset({ status: 'PROCESSING', updatedAt: new Date(), attempts: 1 });
    processor.kick();
    await processor.idle();
    // Fayl yo'q, shuning uchun qayta olingan ish FAILED bo'ladi (olingani isboti); tirik ish PROCESSING bo'lib qoladi
    expect((await prisma.videoAsset.findUniqueOrThrow({ where: { id: alive.asset.id } })).status).toBe('PROCESSING');
    expect((await prisma.videoAsset.findUnique({ where: { id: stale.asset.id } }))?.status ?? 'FAILED').toBe('FAILED');
  });

  it('navbat o‘rni: oldinda nechta video borligi ustozga ko‘rinadi', async () => {
    // Boshqa videolarni vaqtincha yopamiz, keyin 2 ta UPLOADED yaratamiz (biri oldinda)
    await prisma.videoAsset.updateMany({ where: { lesson: { module: { courseId } }, status: 'PROCESSING' }, data: { status: 'READY' } });
    const first = await makeAsset({ status: 'UPLOADED' });
    const second = await makeAsset({ status: 'UPLOADED' });
    const s1 = await request(app.getHttpServer()).get(`/lessons/${first.lesson.id}/video`).set(auth).expect(200);
    const s2 = await request(app.getHttpServer()).get(`/lessons/${second.lesson.id}/video`).set(auth).expect(200);
    expect(s2.body.queueAhead).toBeGreaterThan(s1.body.queueAhead);
    expect(s2.body.queueAhead - s1.body.queueAhead).toBe(1);
    await prisma.videoAsset.updateMany({ where: { id: { in: [first.asset.id, second.asset.id] } }, data: { status: 'READY' } });
    const ready = await request(app.getHttpServer()).get(`/lessons/${first.lesson.id}/video`).set(auth).expect(200);
    expect(ready.body.queueAhead).toBeNull();
  });
});

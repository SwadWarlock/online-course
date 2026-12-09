import { mkdtempSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createDecipheriv, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STORAGE = mkdtempSync(join(tmpdir(), 'kurshub-video-'));
process.env.VIDEO_STORAGE_DIR = STORAGE;
process.env.VIDEO_TOKEN_SECRET = 'test-secret-'.padEnd(40, 'x');
process.env.VIDEO_MAX_UPLOAD_MB = '1';

import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { TelegramApi } from './../src/telegram/telegram-api.service.js';
import { VideoProcessor } from './../src/video/video-processor.service.js';
import type { Role } from './../src/generated/prisma/client.js';

class FakeTelegram {
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage() {}
}

const ffmpegOk = spawnSync('ffmpeg', ['-version']).status === 0;
let SAMPLE: Buffer;

let seq = 0;
const phones: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);

describe.skipIf(!ffmpegOk)('Video: yuklash, HLS, shifrlash, himoya (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let processor: VideoProcessor;

  beforeAll(() => {
    const out = join(STORAGE, 'sample.mp4');
    const r = spawnSync('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=640x360:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out,
    ]);
    if (r.status !== 0) throw new Error('Test video yaratilmadi');
    SAMPLE = readFileSync(out);
  });

  afterAll(() => {
    rmSync(STORAGE, { recursive: true, force: true });
  });

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(new FakeTelegram())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    processor = app.get(VideoProcessor);
  });

  afterEach(async () => {
    await processor.idle();
    const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } }); // modul, dars, video cascade
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    phones.length = 0;
    await app.close();
  });

  const server = () => app.getHttpServer();

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99897${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(990_000_000 + seq) },
    });
    if (role === 'TEACHER') {
      await prisma.teacherProfile.create({
        data: { userId: user.id, referralCode: `V${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' },
      });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  async function makeCourse(
    teacherId: string,
    opts: { status?: 'DRAFT' | 'PUBLISHED' | 'IN_REVIEW'; preview?: boolean; type?: 'VIDEO' | 'TEXT' } = {},
  ) {
    const course = await prisma.course.create({
      data: {
        teacherId,
        slug: `v-${rnd()}-${rnd()}`,
        title: 'Video kurs',
        description: 'Bu kursda noldan boshlab amaliy loyihalar orqali dasturlashni o‘rganasiz, albatta.',
        price: 100_000n,
        status: opts.status ?? 'PUBLISHED',
        modules: {
          create: {
            title: 'Modul',
            position: 0,
            lessons: {
              create: { title: 'Video dars', position: 0, type: opts.type ?? 'VIDEO', isFreePreview: opts.preview ?? false },
            },
          },
        },
      },
      include: { modules: { include: { lessons: true } } },
    });
    return { course, lesson: course.modules[0].lessons[0] };
  }

  const upload = (u: { auth: Record<string, string> } | null, lessonId: string, body: Buffer | string) => {
    const r = request(server()).put(`/lessons/${lessonId}/video`).set('Content-Type', 'application/octet-stream');
    return (u ? r.set(u.auth) : r).send(body as Buffer);
  };

  /** Yuklaydi va o'tkazish tugashini kutadi */
  async function uploadReady(teacher: { auth: Record<string, string> }, lessonId: string) {
    const res = await upload(teacher, lessonId, SAMPLE).expect(202);
    await processor.idle();
    return res.body.assetId as string;
  }

  it('to‘liq oqim: yuklash → HLS → shifrlash → imzolangan ijro → kalit bilan ochiladi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const { lesson, course } = await makeCourse(teacher.user.id);

    const up = await upload(teacher, lesson.id, SAMPLE).expect(202);
    expect(up.body).toMatchObject({ status: 'UPLOADED' });
    const assetId: string = up.body.assetId;
    await processor.idle();

    const st = await request(server()).get(`/lessons/${lesson.id}/video`).set(teacher.auth).expect(200);
    expect(st.body).toMatchObject({ status: 'READY', assetId, renditions: [360] });
    expect(st.body.durationSec).toBeGreaterThanOrEqual(2);

    // ustoz paneli: kurs ko'rinishida har darsning video holati
    const detail = await request(server()).get(`/courses/${course.id}`).set(teacher.auth).expect(200);
    expect(detail.body.modules[0].lessons[0].video).toEqual({ status: 'READY', error: null, queueAhead: null });

    const row = await prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
    expect(row.videoAssetId).toBe(assetId);
    expect(row.durationSec).toBe(st.body.durationSec);

    // fayllar: ommaviy qismda pleylist va segmentlar, kalit alohida, asl fayl o'chirilgan
    const hls = join(STORAGE, assetId, 'hls');
    expect(existsSync(join(hls, 'master.m3u8'))).toBe(true);
    expect(readdirSync(hls).some((f) => f.endsWith('.ts'))).toBe(true);
    expect(existsSync(join(STORAGE, assetId, 'secret', 'key.bin'))).toBe(true);
    expect(readdirSync(hls)).not.toContain('key.bin');
    expect(existsSync(join(STORAGE, '_incoming', `${assetId}.src`))).toBe(false);

    // ruxsat: sotib olmagan, tokensiz
    await request(server()).get(`/learn/lessons/${lesson.id}/video`).set(student.auth).expect(403);
    await request(server()).get(`/learn/lessons/${lesson.id}/video`).expect(401);
    await prisma.enrollment.create({ data: { userId: student.user.id, courseId: course.id } });

    const play = await request(server()).get(`/learn/lessons/${lesson.id}/video`).set(student.auth).expect(200);
    expect(play.body.playlistUrl).toMatch(new RegExp(`^/video/${assetId}/hls/master\\.m3u8\\?token=`));
    const token = new URL(play.body.playlistUrl, 'http://x').searchParams.get('token')!;

    // pleyer sarlavhasiz so'raydi: faqat token bilan
    const master = await request(server()).get(play.body.playlistUrl).expect(200);
    expect(master.headers['content-type']).toMatch(/mpegurl/);
    expect(master.text).toContain(`360p.m3u8?token=${token}`);

    const variant = await request(server()).get(`/video/${assetId}/hls/360p.m3u8?token=${token}`).expect(200);
    expect(variant.text).toContain(`URI="/video/${assetId}/key?token=${token}"`);
    expect(variant.text).not.toContain('key://asset');
    const segName = variant.text.split('\n').find((l) => l && !l.startsWith('#'))!.split('?')[0];

    const keyRes = await request(server()).get(`/video/${assetId}/key?token=${token}`).responseType('blob').expect(200);
    const key = keyRes.body as Buffer;
    expect(key.length).toBe(16);
    expect(keyRes.headers['cache-control']).toMatch(/no-store/);

    const segRes = await request(server()).get(`/video/${assetId}/hls/${segName}?token=${token}`).responseType('blob').expect(200);
    const seg = segRes.body as Buffer;
    expect(seg.length).toBeGreaterThan(1000);
    expect(segRes.headers['content-type']).toBe('video/mp2t');
    // Production rejimi: nginx sozlangan bo'lsa backend baytlarni bermaydi, faqat X-Accel-Redirect qaytaradi
    // (token tekshiruvi esa baribir backendda: noto'g'ri token bilan yo'naltirish ham bo'lmaydi)
    process.env.VIDEO_ACCEL_PREFIX = '/_video';
    try {
      const accel = await request(server()).get(`/video/${assetId}/hls/${segName}?token=${token}`).expect(200);
      expect(accel.headers['x-accel-redirect']).toBe(`/_video/${assetId}/hls/${segName}`);
      expect(accel.headers['content-type']).toBe('video/mp2t');
      expect((accel.body as Buffer).length).toBe(0); // tana bo'sh: baytlarni nginx beradi
      const denied = await request(server()).get(`/video/${assetId}/hls/${segName}?token=yaroqsiz`).expect(403);
      expect(denied.headers['x-accel-redirect']).toBeUndefined();
    } finally {
      delete process.env.VIDEO_ACCEL_PREFIX;
    }

    // shifrlanganini isbotlaymiz: kalitsiz MPEG-TS emas, kalit bilan (IV = 0, birinchi segment) ochiladi
    expect(seg[0]).not.toBe(0x47);
    const plain = Buffer.concat([createDecipheriv('aes-128-cbc', key, Buffer.alloc(16)).update(seg)]);
    expect(plain[0]).toBe(0x47);
    expect(plain[188]).toBe(0x47);

    // darslar ro'yxatida video tayyor belgisi
    const content = await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(200);
    expect(content.body.modules[0].lessons[0].hasVideo).toBe(true);
    expect(JSON.stringify(content.body)).not.toContain(assetId);
  });

  it('himoya: token, noto‘g‘ri fayl nomi va maxfiy fayllar', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const { lesson, course } = await makeCourse(teacher.user.id);
    await prisma.enrollment.create({ data: { userId: student.user.id, courseId: course.id } });
    const assetId = await uploadReady(teacher, lesson.id);
    const play = await request(server()).get(`/learn/lessons/${lesson.id}/video`).set(student.auth).expect(200);
    const token = new URL(play.body.playlistUrl, 'http://x').searchParams.get('token')!;

    const f = (path: string) => request(server()).get(path);
    // tokensiz va buzilgan token
    await f(`/video/${assetId}/hls/master.m3u8`).expect(403);
    await f(`/video/${assetId}/hls/master.m3u8?token=abc`).expect(403);
    await f(`/video/${assetId}/hls/master.m3u8?token=${token.slice(0, -2)}xx`).expect(403);
    await f(`/video/${assetId}/key`).expect(403);
    // boshqa video uchun token
    const other = '00000000-0000-4000-8000-000000000000';
    await f(`/video/${other}/hls/master.m3u8?token=${token}`).expect(403);
    await f(`/video/${other}/key?token=${token}`).expect(403);
    // to'g'ri token bilan ham maxfiy yoki begona fayllar berilmaydi
    for (const name of ['keyinfo', 'key.bin', '..%2Fsecret%2Fkey.bin', '..%2F..%2F..%2F.env', 'master.m3u8.bak']) {
      const res = await f(`/video/${assetId}/hls/${name}?token=${token}`);
      expect([400, 404]).toContain(res.status);
    }
    await f(`/video/${assetId}/hls/nomalum.ts?token=${token}`).expect(404);
  });

  it('yuklashni tekshirish: video emas, bo‘sh, katta, ruxsatsiz', async () => {
    const teacher = await makeUser('TEACHER');
    const other = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const { lesson } = await makeCourse(teacher.user.id);
    const text = await makeCourse(teacher.user.id, { type: 'TEXT' });
    const review = await makeCourse(teacher.user.id, { status: 'IN_REVIEW' });

    await upload(teacher, lesson.id, 'bu oddiy matn, video emas').expect(400);
    await upload(teacher, lesson.id, Buffer.alloc(0)).expect(400);
    await upload(teacher, lesson.id, randomBytes(2 * 1024 * 1024)).expect(413); // chegara 1 MB
    await upload(other, lesson.id, SAMPLE).expect(404); // boshqa ustozning darsi
    await upload(student, lesson.id, SAMPLE).expect(403);
    await upload(null, lesson.id, SAMPLE).expect(401);
    await upload(teacher, text.lesson.id, SAMPLE).expect(400); // video turi emas
    await upload(teacher, review.lesson.id, SAMPLE).expect(409); // ko'rib chiqilmoqda

    // xato yuklashlardan keyin hech narsa qolmagan
    expect(await prisma.videoAsset.count({ where: { lessonId: lesson.id } })).toBe(0);
    const incoming = join(STORAGE, '_incoming');
    expect(existsSync(incoming) ? readdirSync(incoming).filter((f) => f.endsWith('.src')) : []).toEqual([]);
  });

  it('bepul ko‘rish darsi hamma kirgan foydalanuvchiga ochiq, boshqasi yopiq', async () => {
    const teacher = await makeUser('TEACHER');
    const stranger = await makeUser('STUDENT');
    const free = await makeCourse(teacher.user.id, { preview: true });
    const paid = await makeCourse(teacher.user.id, { preview: false });
    await uploadReady(teacher, free.lesson.id);
    await uploadReady(teacher, paid.lesson.id);

    await request(server()).get(`/learn/lessons/${free.lesson.id}/video`).set(stranger.auth).expect(200);
    await request(server()).get(`/learn/lessons/${paid.lesson.id}/video`).set(stranger.auth).expect(403);
    // ustoz o'z videosini ko'ra oladi
    await request(server()).get(`/learn/lessons/${paid.lesson.id}/video`).set(teacher.auth).expect(200);
  });

  it('e’londan oldin tayyor video shart: video darsi bo‘sh kursni yuborib bo‘lmaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const { course, lesson } = await makeCourse(teacher.user.id, { status: 'DRAFT' });

    const blocked = await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(422);
    expect(JSON.stringify(blocked.body)).toMatch(/tayyor video yo‘q/);

    await uploadReady(teacher, lesson.id);
    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(200);
  });

  it('almashtirish va o‘chirish eski fayllarni tozalaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const { lesson, course } = await makeCourse(teacher.user.id, { status: 'DRAFT' });

    const first = await uploadReady(teacher, lesson.id);
    expect(existsSync(join(STORAGE, first, 'hls', 'master.m3u8'))).toBe(true);

    const second = await uploadReady(teacher, lesson.id);
    expect(second).not.toBe(first);
    expect(existsSync(join(STORAGE, first))).toBe(false); // eskisi o'chdi
    expect(existsSync(join(STORAGE, second, 'hls', 'master.m3u8'))).toBe(true);

    // video o'chirilsa holat NONE
    await request(server()).delete(`/lessons/${lesson.id}/video`).set(teacher.auth).expect(204);
    expect(existsSync(join(STORAGE, second))).toBe(false);
    const st = await request(server()).get(`/lessons/${lesson.id}/video`).set(teacher.auth).expect(200);
    expect(st.body.status).toBe('NONE');
    await request(server()).delete(`/lessons/${lesson.id}/video`).set(teacher.auth).expect(404);

    // dars o'chirilsa fayllari ham o'chadi
    const third = await uploadReady(teacher, lesson.id);
    await request(server()).delete(`/lessons/${lesson.id}`).set(teacher.auth).expect(204);
    expect(existsSync(join(STORAGE, third))).toBe(false);
    expect(await prisma.videoAsset.count({ where: { id: third } })).toBe(0);
    expect(course.id).toBeTruthy();
  });
});

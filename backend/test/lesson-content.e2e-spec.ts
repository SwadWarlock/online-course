import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FILES = mkdtempSync(join(tmpdir(), 'kurshub-lessonfiles-'));
process.env.LESSON_FILES_DIR = FILES;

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
const pdf = () => Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(500)]);

describe('FILE va QUIZ darslari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const phones: string[] = [];
  let seq = 0;

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99894${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({ data: { phone, role, name: `Dars ${role}`, telegramId: String(910_000_000 + seq) } });
    if (role === 'TEACHER') await prisma.teacherProfile.create({ data: { userId: user.id, referralCode: `L${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED' } });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } as Record<string, string> };
  }
  type U = Awaited<ReturnType<typeof makeUser>>;
  const server = () => app.getHttpServer();

  async function setup(status: 'DRAFT' | 'PUBLISHED' = 'PUBLISHED') {
    const teacher = await makeUser('TEACHER');
    const course = await prisma.course.create({ data: { teacherId: teacher.user.id, slug: `lc-${rnd()}-${rnd()}`, title: 'Dars mazmuni kursi', price: 100_000n, status, publishedAt: new Date() } });
    const module = await prisma.module.create({ data: { courseId: course.id, title: 'Modul', position: 1 } });
    const lesson = (type: 'FILE' | 'QUIZ' | 'TEXT', position: number) => prisma.lesson.create({ data: { moduleId: module.id, title: `${type} darsi`, type, position } });
    return { teacher, course, module, lesson };
  }
  const enroll = (u: U, courseId: string) => prisma.enrollment.create({ data: { userId: u.user.id, courseId } });
  const putFile = (u: U, lessonId: string, name: string, body: Buffer) =>
    request(server()).put(`/lessons/${lessonId}/file?name=${encodeURIComponent(name)}`).set(u.auth).set('Content-Type', 'application/octet-stream').send(body);

  const quizBody = {
    passPercent: 60,
    questions: [
      { text: '2+2?', options: [{ text: '3' }, { text: '4' }], correctIndex: 1 },
      { text: 'Poytaxt?', options: [{ text: 'Toshkent' }, { text: 'Buxoro' }, { text: 'Xiva' }], correctIndex: 0 },
    ],
  };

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
    await prisma.quizAttempt.deleteMany({ where: { userId: { in: ids } } });
    await prisma.lessonProgress.deleteMany({ where: { userId: { in: ids } } });
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
    rmSync(FILES, { recursive: true, force: true });
  });

  describe('fayl darsi', () => {
    it('ustoz PDF yuklaydi; talaba yuklab oladi (faqat yuklab olish sarlavhalari bilan); begona kirmaydi', async () => {
      const { teacher, course, lesson } = await setup();
      const l = await lesson('FILE', 1);
      const student = await makeUser('STUDENT');
      const stranger = await makeUser('STUDENT');
      await enroll(student, course.id);

      const body = pdf();
      const up = await putFile(teacher, l.id, 'Konspekt "1" Oʻzbek.pdf', body).expect(200);
      expect(up.body).toMatchObject({ fileName: 'Konspekt 1 Oʻzbek.pdf', fileSize: body.length });
      expect(readdirSync(FILES).filter((f) => f.endsWith('.bin'))).toHaveLength(1);

      const dl = await request(server()).get(`/learn/lessons/${l.id}/file`).set(student.auth).buffer().parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      }).expect(200);
      expect(Buffer.compare(dl.body as Buffer, body)).toBe(0);
      expect(dl.headers['content-type']).toBe('application/octet-stream');
      expect(dl.headers['content-disposition']).toMatch(/^attachment;/);
      expect(dl.headers['content-disposition']).toContain("filename*=UTF-8''");
      expect(dl.headers['x-content-type-options']).toBe('nosniff');
      expect(dl.headers['cache-control']).toMatch(/no-store/);

      await request(server()).get(`/learn/lessons/${l.id}/file`).set(stranger.auth).expect(403);
      await request(server()).get(`/learn/lessons/${l.id}/file`).expect(401);
      await request(server()).get(`/learn/lessons/${l.id}/file`).set(teacher.auth).expect(200); // ustozning o'zi
    });

    it('turi/nomi/hajmi/egasi tekshiriladi; fayl almashtirilganda eskisi o‘chadi', async () => {
      const { teacher, lesson } = await setup('DRAFT');
      const other = await makeUser('TEACHER');
      const bins = () => readdirSync(FILES).filter((x) => x.endsWith('.bin'));
      const baseline = bins().length; // boshqa testlarning fayllari ham shu papkada
      const f = await lesson('FILE', 1);
      const text = await lesson('TEXT', 2);

      await putFile(teacher, f.id, 'virus.exe', Buffer.from('MZ\x90\x00 bajariladigan')).expect(400);
      await putFile(teacher, f.id, 'sahifa.html', Buffer.from('<html><script>alert(1)</script></html>')).expect(400);
      await putFile(teacher, f.id, 'soxta.pdf', Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), randomBytes(50)])).expect(400); // ZIP, PDF nomi bilan
      await putFile(teacher, f.id, 'bosh.pdf', Buffer.alloc(0)).expect(400);
      await putFile(teacher, text.id, 'ok.pdf', pdf()).expect(400); // matnli darsga fayl
      await putFile(other, f.id, 'ok.pdf', pdf()).expect(404); // begona ustoz
      await request(server()).put(`/lessons/${f.id}/file?name=a.pdf`).send(pdf()).expect(401);
      expect(bins()).toHaveLength(baseline); // rad etilganlar diskda qolmaydi

      await putFile(teacher, f.id, 'birinchi.pdf', pdf()).expect(200);
      const first = bins();
      expect(first).toHaveLength(baseline + 1);
      await putFile(teacher, f.id, 'ikkinchi.pdf', pdf()).expect(200);
      const second = bins();
      expect(second).toHaveLength(baseline + 1); // eskisi o'chdi
      expect(second.filter((x) => !first.includes(x))).toHaveLength(1);

      await request(server()).delete(`/lessons/${f.id}/file`).set(teacher.auth).expect(200);
      expect(bins()).toHaveLength(baseline);
    });

    it('dars va modul o‘chirilsa fayl ham o‘chadi; e’lon qilinmagan kursning faylini begona ko‘rmaydi', async () => {
      const { teacher, module, lesson } = await setup('DRAFT');
      const bins = () => readdirSync(FILES).filter((x) => x.endsWith('.bin')).length;
      const baseline = bins();
      const f1 = await lesson('FILE', 1);
      const f2 = await lesson('FILE', 2);
      await putFile(teacher, f1.id, 'a.pdf', pdf()).expect(200);
      await putFile(teacher, f2.id, 'b.pdf', pdf()).expect(200);
      expect(bins()).toBe(baseline + 2);
      const stranger = await makeUser('STUDENT');
      await request(server()).get(`/learn/lessons/${f1.id}/file`).set(stranger.auth).expect(404); // mavjudligi ham oshkor bo'lmaydi

      await request(server()).delete(`/lessons/${f1.id}`).set(teacher.auth).expect((r) => expect(r.status).toBeLessThan(300));
      expect(bins()).toBe(baseline + 1);
      await request(server()).delete(`/modules/${module.id}`).set(teacher.auth).expect((r) => expect(r.status).toBeLessThan(300));
      expect(bins()).toBe(baseline);
    });

    it('kursni yuborishda faylsiz FILE darsi va savolsiz QUIZ darsi ko‘rsatiladi', async () => {
      const { teacher, course, lesson } = await setup('DRAFT');
      await prisma.course.update({ where: { id: course.id }, data: { description: 'x'.repeat(60) } });
      await lesson('FILE', 1);
      await lesson('QUIZ', 2);
      const res = await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).send({}).expect(422);
      const msg = JSON.stringify(res.body);
      expect(msg).toContain('fayl yuklanmagan');
      expect(msg).toContain('savollar yo‘q');
    });
  });

  describe('test darsi', () => {
    it('ustoz test yaratadi; talaba to‘g‘ri javobsiz ko‘radi; o‘tsa dars tugaydi', async () => {
      const { teacher, course, lesson } = await setup();
      const l = await lesson('QUIZ', 1);
      const student = await makeUser('STUDENT');
      await enroll(student, course.id);

      await request(server()).put(`/lessons/${l.id}/quiz`).set(student.auth).send(quizBody).expect(403);
      await request(server()).put(`/lessons/${l.id}/quiz`).set(teacher.auth).send({ questions: [] }).expect(400);
      const saved = await request(server()).put(`/lessons/${l.id}/quiz`).set(teacher.auth).send(quizBody).expect(200);
      expect(saved.body.questions.map((q: { correctIndex: number }) => q.correctIndex)).toEqual([1, 0]);
      expect((await request(server()).get(`/lessons/${l.id}/quiz`).set(teacher.auth).expect(200)).body.passPercent).toBe(60);

      const view = (await request(server()).get(`/learn/lessons/${l.id}/quiz`).set(student.auth).expect(200)).body;
      expect(JSON.stringify(view)).not.toMatch(/correct/i);
      expect(view).toMatchObject({ passPercent: 60, canAttempt: true, passed: false, attempts: [] });

      const pick = (idx: number[]) => ({ answers: view.questions.map((q: { id: string; options: { id: string }[] }, i: number) => ({ questionId: q.id, optionId: q.options[idx[i]!]!.id })) });
      const fail = await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send(pick([0, 1])).expect(200);
      expect(fail.body).toMatchObject({ scorePercent: 0, passed: false });
      expect(fail.body.correctOptionIds).toBeUndefined(); // o'tmaguncha to'g'ri javoblar ochilmaydi
      let prog = await prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: student.user.id, lessonId: l.id } } });
      expect(prog?.completedAt ?? null).toBeNull();

      const half = await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send(pick([1, 1])).expect(200);
      expect(half.body).toMatchObject({ scorePercent: 50, passed: false }); // 50 < 60

      const pass = await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send(pick([1, 0])).expect(200);
      expect(pass.body).toMatchObject({ scorePercent: 100, passed: true });
      expect(Object.keys(pass.body.correctOptionIds)).toHaveLength(2);
      prog = await prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: student.user.id, lessonId: l.id } } });
      expect(prog?.completedAt).not.toBeNull();
      expect((await prisma.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: student.user.id, courseId: course.id } } })).completedAt).not.toBeNull(); // yagona dars

      const after = (await request(server()).get(`/learn/lessons/${l.id}/quiz`).set(student.auth).expect(200)).body;
      expect(after).toMatchObject({ passed: true, bestPercent: 100 });
      expect(after.attempts).toHaveLength(3);
    });

    it('noto‘g‘ri topshirish rad etiladi; begona va ustoz topshira olmaydi; o‘qish uchun kirish talab qilinadi', async () => {
      const { teacher, course, lesson } = await setup();
      const l = await lesson('QUIZ', 1);
      await request(server()).put(`/lessons/${l.id}/quiz`).set(teacher.auth).send(quizBody).expect(200);
      const student = await makeUser('STUDENT');
      const stranger = await makeUser('STUDENT');
      await enroll(student, course.id);
      const view = (await request(server()).get(`/learn/lessons/${l.id}/quiz`).set(student.auth).expect(200)).body;
      const ids = view.questions.map((q: { id: string; options: { id: string }[] }) => ({ questionId: q.id, optionId: q.options[0].id }));

      await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send({ answers: [ids[0]] }).expect(400); // yetishmaydi
      await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send({ answers: [ids[0], { ...ids[1], optionId: 'soxta' }] }).expect(400);
      await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(student.auth).send({ answers: [ids[0], ids[0]] }).expect(400); // takror
      await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(stranger.auth).send({ answers: ids }).expect(403);
      await request(server()).post(`/learn/lessons/${l.id}/quiz/attempts`).set(teacher.auth).send({ answers: ids }).expect(409);
      await request(server()).get(`/learn/lessons/${l.id}/quiz`).set(stranger.auth).expect(403);
      expect(await prisma.quizAttempt.count({ where: { lessonId: l.id } })).toBe(0);
      // Ustoz o'z testini ko'ra oladi (urinish bermaydi)
      expect((await request(server()).get(`/learn/lessons/${l.id}/quiz`).set(teacher.auth).expect(200)).body.canAttempt).toBe(false);
    });

    it('/learn/courses/:id javobida test to‘g‘ri javoblari chiqmaydi; hasQuiz bor', async () => {
      const { teacher, course, lesson } = await setup();
      const l = await lesson('QUIZ', 1);
      await request(server()).put(`/lessons/${l.id}/quiz`).set(teacher.auth).send(quizBody).expect(200);
      const student = await makeUser('STUDENT');
      await enroll(student, course.id);
      const res = await request(server()).get(`/learn/courses/${course.id}`).set(student.auth).expect(200);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(/correctId|correctIndex/);
      expect(res.body.modules[0].lessons[0]).toMatchObject({ type: 'QUIZ', hasQuiz: true });
      const mine = await request(server()).get(`/courses/${course.id}`).set(teacher.auth).expect(200);
      expect(JSON.stringify(mine.body)).not.toMatch(/correctId/);
    });
  });
});

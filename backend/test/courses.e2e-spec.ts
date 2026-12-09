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

class FakeTelegram {
  sent: { chatId: string | number; text: string }[] = [];
  botUsername = 'test_bot';
  enabled = false;
  async sendMessage(chatId: string | number, text: string) {
    this.sent.push({ chatId, text });
  }
}

const DESC =
  'Bu kursda noldan boshlab Python dasturlash tilini amaliy loyihalar orqali o‘rganasiz.';

let seq = 0;
const phones: string[] = [];
const categorySlugs: string[] = [];
const rnd = () => Math.random().toString(36).slice(2, 8);

describe('Kurslar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let bot: FakeTelegram;

  beforeEach(async () => {
    bot = new FakeTelegram();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(bot)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterEach(async () => {
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    await prisma.course.deleteMany({ where: { teacherId: { in: ids } } }); // modul/dars cascade
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.category.deleteMany({ where: { slug: { in: categorySlugs } } });
    phones.length = 0;
    categorySlugs.length = 0;
    await app.close();
  });

  const server = () => app.getHttpServer();

  async function makeUser(role: Role) {
    seq += 1;
    const phone = `+99893${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
    phones.push(phone);
    const user = await prisma.user.create({
      data: { phone, role, name: `Test ${role} ${seq}`, telegramId: String(900_000_000 + seq) },
    });
    if (role === 'TEACHER') {
      await prisma.teacherProfile.create({
        data: { userId: user.id, referralCode: `T${rnd()}${seq}`.toUpperCase().slice(0, 8), status: 'APPROVED', bio: 'Test ustoz' },
      });
    }
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  /** Modul + dars bilan to'ldirilgan qoralama kurs */
  async function draftCourse(teacher: Awaited<ReturnType<typeof makeUser>>, extra: object = {}) {
    const c = await request(server())
      .post('/courses')
      .set(teacher.auth)
      .send({ title: 'Python asoslari', description: DESC, price: 350_000, ...extra })
      .expect(201);
    const m = await request(server())
      .post(`/courses/${c.body.id}/modules`)
      .set(teacher.auth)
      .send({ title: '1-modul: Kirish' })
      .expect(201);
    const l = await request(server())
      .post(`/modules/${m.body.id}/lessons`)
      .set(teacher.auth)
      .send({ title: 'Salom, dunyo!', type: 'TEXT', content: 'print("salom")', isFreePreview: true })
      .expect(201);
    return { course: c.body, module: m.body, lesson: l.body };
  }

  it('ustoz kurs yaratadi (narx son, slug yaratiladi); o‘quvchi va tokensiz rad etiladi', async () => {
    const teacher = await makeUser('TEACHER');
    const student = await makeUser('STUDENT');
    const body = { title: 'Python asoslari', price: 350_000 };

    const res = await request(server()).post('/courses').set(teacher.auth).send(body).expect(201);
    expect(res.body).toMatchObject({ status: 'DRAFT', price: 350_000, language: 'uz' });
    expect(res.body.slug).toMatch(/^python-asoslari-[0-9a-f]{6}$/);

    await request(server()).post('/courses').set(student.auth).send(body).expect(403);
    await request(server()).post('/courses').send(body).expect(401);
  });

  it('noto‘g‘ri kirishlar 400: arzon narx, qisqa sarlavha, noma’lum kategoriya', async () => {
    const teacher = await makeUser('TEACHER');
    const post = (b: object) => request(server()).post('/courses').set(teacher.auth).send(b);
    await post({ title: 'Python asoslari', price: 500 }).expect(400);
    await post({ title: 'Py', price: 350_000 }).expect(400);
    await post({ title: 'Python asoslari', price: 350_000.5 }).expect(400);
    await post({
      title: 'Python asoslari',
      price: 350_000,
      categoryId: '00000000-0000-4000-8000-000000000000',
    }).expect(400);
  });

  it('modul va darslarni qo‘shish, tartiblash, o‘chirish', async () => {
    const teacher = await makeUser('TEACHER');
    const { course, module } = await draftCourse(teacher);

    const l2 = await request(server())
      .post(`/modules/${module.id}/lessons`)
      .set(teacher.auth)
      .send({ title: 'O‘zgaruvchilar', type: 'VIDEO', durationSec: 600 })
      .expect(201);
    expect(l2.body.position).toBe(1);

    const m2 = await request(server())
      .post(`/courses/${course.id}/modules`)
      .set(teacher.auth)
      .send({ title: '2-modul' })
      .expect(201);
    expect(m2.body.position).toBe(1);

    // modullarni almashtirish
    await request(server())
      .put(`/courses/${course.id}/modules/order`)
      .set(teacher.auth)
      .send({ ids: [m2.body.id, module.id] })
      .expect(200);
    // to'liq bo'lmagan ro'yxat rad etiladi
    await request(server())
      .put(`/courses/${course.id}/modules/order`)
      .set(teacher.auth)
      .send({ ids: [m2.body.id] })
      .expect(400);

    const detail = await request(server()).get(`/courses/${course.id}`).set(teacher.auth).expect(200);
    expect(detail.body.modules.map((m: { id: string }) => m.id)).toEqual([m2.body.id, module.id]);

    // darslarni almashtirish
    const lessonIds = detail.body.modules[1].lessons.map((l: { id: string }) => l.id);
    await request(server())
      .put(`/modules/${module.id}/lessons/order`)
      .set(teacher.auth)
      .send({ ids: [...lessonIds].reverse() })
      .expect(200);

    await request(server()).delete(`/lessons/${l2.body.id}`).set(teacher.auth).expect(204);
    await request(server()).delete(`/modules/${m2.body.id}`).set(teacher.auth).expect(204);
    await request(server()).delete(`/modules/${m2.body.id}`).set(teacher.auth).expect(404);
  });

  it('boshqa ustozning kursi 404 (mavjudligi sezilmaydi)', async () => {
    const owner = await makeUser('TEACHER');
    const other = await makeUser('TEACHER');
    const { course, module, lesson } = await draftCourse(owner);

    await request(server()).get(`/courses/${course.id}`).set(other.auth).expect(404);
    await request(server()).patch(`/courses/${course.id}`).set(other.auth).send({ price: 20_000 }).expect(404);
    await request(server()).post(`/courses/${course.id}/submit`).set(other.auth).expect(404);
    await request(server()).post(`/courses/${course.id}/modules`).set(other.auth).send({ title: 'Hack' }).expect(404);
    await request(server()).patch(`/modules/${module.id}`).set(other.auth).send({ title: 'Hack' }).expect(404);
    await request(server()).patch(`/lessons/${lesson.id}`).set(other.auth).send({ title: 'Hack' }).expect(404);
    await request(server()).delete(`/lessons/${lesson.id}`).set(other.auth).expect(404);

    const mine = await request(server()).get('/courses/mine').set(other.auth).expect(200);
    expect(mine.body).toEqual([]);
  });

  it('bo‘sh yoki tavsifsiz kursni yuborib bo‘lmaydi (422)', async () => {
    const teacher = await makeUser('TEACHER');
    const c = await request(server())
      .post('/courses')
      .set(teacher.auth)
      .send({ title: 'Bo‘sh kurs', price: 50_000 })
      .expect(201);
    const res = await request(server()).post(`/courses/${c.body.id}/submit`).set(teacher.auth).expect(422);
    expect(JSON.stringify(res.body)).toMatch(/Tavsif/);
    expect(JSON.stringify(res.body)).toMatch(/modul/);
  });

  it('to‘liq oqim: yuborish → admin e’lon qiladi → katalogda ko‘rinadi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    const { course } = await draftCourse(teacher);

    // e'londan oldin katalogda yo'q
    await request(server()).get(`/catalog/courses/${course.slug}`).expect(404);

    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(200);
    // ko'rib chiqilayotganda tahrirlab bo'lmaydi
    await request(server()).patch(`/courses/${course.id}`).set(teacher.auth).send({ price: 20_000 }).expect(409);
    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(409);

    // ustoz admin ro'yxatini ko'ra olmaydi
    await request(server()).get('/admin/courses').set(teacher.auth).expect(403);
    const queue = await request(server()).get('/admin/courses?status=IN_REVIEW').set(admin.auth).expect(200);
    expect(queue.body.map((c: { id: string }) => c.id)).toContain(course.id);

    await request(server()).post(`/admin/courses/${course.id}/publish`).set(teacher.auth).expect(403);
    await request(server()).post(`/admin/courses/${course.id}/publish`).set(admin.auth).expect(200);
    expect(bot.sent.at(-1)?.text).toMatch(/e'lon qilindi/);
    await request(server()).post(`/admin/courses/${course.id}/publish`).set(admin.auth).expect(409);

    // ommaviy katalog: tokensiz, dars matni yo'q
    const detail = await request(server()).get(`/catalog/courses/${course.slug}`).expect(200);
    expect(detail.body).toMatchObject({ title: 'Python asoslari', price: 350_000 });
    expect(detail.body.modules[0].lessons[0]).toMatchObject({ title: 'Salom, dunyo!', isFreePreview: true });
    expect(JSON.stringify(detail.body)).not.toMatch(/print\(/); // dars matni oshkor qilinmaydi
    expect(JSON.stringify(detail.body)).not.toMatch(/videoAssetId/);

    const list = await request(server()).get('/catalog/courses?q=python').expect(200);
    expect(list.body.items.map((c: { id: string }) => c.id)).toContain(course.id);

    // e'londan keyin tahrirlash mumkin; arxivlangach katalogdan chiqadi
    await request(server()).patch(`/courses/${course.id}`).set(teacher.auth).send({ price: 400_000 }).expect(200);
    await request(server()).post(`/courses/${course.id}/archive`).set(teacher.auth).expect(200);
    await request(server()).get(`/catalog/courses/${course.slug}`).expect(404);
    await request(server()).patch(`/courses/${course.id}`).set(teacher.auth).send({ price: 20_000 }).expect(409);
  });

  it('admin qaytarsa: sabab bilan DRAFT, ustoz tuzatib qayta yuboradi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    const { course } = await draftCourse(teacher);
    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(200);

    await request(server()).post(`/admin/courses/${course.id}/reject`).set(admin.auth).send({}).expect(400);
    await request(server())
      .post(`/admin/courses/${course.id}/reject`)
      .set(admin.auth)
      .send({ reason: 'Darslar soni juda kam' })
      .expect(200);
    expect(bot.sent.at(-1)?.text).toMatch(/Darslar soni juda kam/);

    const back = await request(server()).get(`/courses/${course.id}`).set(teacher.auth).expect(200);
    expect(back.body).toMatchObject({ status: 'DRAFT', rejectionReason: 'Darslar soni juda kam' });

    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(200);
    const again = await request(server()).get(`/courses/${course.id}`).set(teacher.auth).expect(200);
    expect(again.body.rejectionReason).toBeNull();
  });

  it('kategoriya: admin yaratadi, katalog filtrlaydi', async () => {
    const teacher = await makeUser('TEACHER');
    const admin = await makeUser('ADMIN');
    const slug = `test-${rnd()}`;
    categorySlugs.push(slug);

    await request(server()).post('/admin/categories').set(teacher.auth).send({ name: 'Test', slug }).expect(403);
    const cat = await request(server()).post('/admin/categories').set(admin.auth).send({ name: 'Test kategoriya', slug }).expect(201);
    await request(server()).post('/admin/categories').set(admin.auth).send({ name: 'Takror', slug }).expect(409);

    const { course } = await draftCourse(teacher, { categoryId: cat.body.id });
    await request(server()).post(`/courses/${course.id}/submit`).set(teacher.auth).expect(200);
    await request(server()).post(`/admin/courses/${course.id}/publish`).set(admin.auth).expect(200);

    const filtered = await request(server()).get(`/catalog/courses?category=${slug}`).expect(200);
    expect(filtered.body.items.map((c: { id: string }) => c.id)).toEqual([course.id]);
    const empty = await request(server()).get('/catalog/courses?category=yoq-kategoriya').expect(200);
    expect(empty.body.items).toEqual([]);
    const cats = await request(server()).get('/catalog/categories').expect(200);
    expect(cats.body.map((c: { slug: string }) => c.slug)).toContain(slug);
  });
});

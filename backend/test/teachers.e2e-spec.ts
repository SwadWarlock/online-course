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

let seq = 0;
const phones: string[] = [];
function newPhone() {
  seq += 1;
  const p = `+99891${String((Date.now() + seq) % 10_000_000).padStart(7, '0')}`;
  phones.push(p);
  return p;
}

const BIO = 'Men 8 yildan beri dasturlash va ma’lumotlar tahlilidan dars beraman.';

describe('Ustoz arizasi va admin tasdig‘i (e2e)', () => {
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
    await prisma.ledgerAccount.deleteMany({ where: { teacherId: { in: ids } } });
    await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    phones.length = 0;
    await app.close();
  });

  const server = () => app.getHttpServer();

  async function makeUser(role: Role = 'STUDENT') {
    const user = await prisma.user.create({
      data: { phone: newPhone(), role, telegramId: String(800_000_000 + seq) },
    });
    const { accessToken } = await tokens.issue(user.id, { method: 'test' });
    return { user, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  it('o‘quvchi ariza beradi, takroriy ariza 409', async () => {
    const { auth } = await makeUser();
    const res = await request(server())
      .post('/teachers/apply')
      .set(auth)
      .send({ name: 'Aziz Karimov', bio: BIO })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING', plan: 'START' });
    expect(res.body.referralCode).toMatch(/^[A-Z2-9]{8}$/);

    await request(server()).post('/teachers/apply').set(auth).send({ bio: BIO }).expect(409);
    await request(server()).get('/teachers/me').set(auth).expect(200);
  });

  it('juda qisqa bio rad etiladi (400)', async () => {
    const { auth } = await makeUser();
    await request(server()).post('/teachers/apply').set(auth).send({ bio: 'qisqa' }).expect(400);
  });

  it('tokensiz 401, arizasiz /teachers/me 404', async () => {
    await request(server()).post('/teachers/apply').send({ bio: BIO }).expect(401);
    const { auth } = await makeUser();
    await request(server()).get('/teachers/me').set(auth).expect(404);
  });

  it('admin bo‘lmagan foydalanuvchi admin marshrutlariga kira olmaydi (403)', async () => {
    const student = await makeUser();
    const teacher = await makeUser('TEACHER');
    await request(server()).get('/admin/teachers').set(student.auth).expect(403);
    await request(server()).get('/admin/teachers').set(teacher.auth).expect(403);
    await request(server())
      .post(`/admin/teachers/${student.user.id}/approve`)
      .set(student.auth)
      .expect(403);
  });

  it('admin tasdiqlaydi: rol TEACHER, ledger hisobi yaratiladi, ustozga xabar boradi', async () => {
    const admin = await makeUser('ADMIN');
    const student = await makeUser();
    await request(server()).post('/teachers/apply').set(student.auth).send({ bio: BIO }).expect(201);

    const list = await request(server())
      .get('/admin/teachers?status=PENDING')
      .set(admin.auth)
      .expect(200);
    expect(list.body.map((r: { userId: string }) => r.userId)).toContain(student.user.id);

    await request(server())
      .post(`/admin/teachers/${student.user.id}/approve`)
      .set(admin.auth)
      .expect(200);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: student.user.id } });
    expect(user.role).toBe('TEACHER');
    const account = await prisma.ledgerAccount.findUnique({ where: { teacherId: student.user.id } });
    expect(account?.type).toBe('TEACHER_BALANCE');
    expect(bot.sent.at(-1)?.text).toMatch(/tasdiqlandi/);

    const me = await request(server()).get('/me').set(student.auth).expect(200);
    expect(me.body.role).toBe('TEACHER');
    const profile = await request(server()).get('/teachers/me').set(student.auth).expect(200);
    expect(profile.body.status).toBe('APPROVED');

    // takroriy tasdiq 409, ledger hisobi ikkilanmaydi
    await request(server())
      .post(`/admin/teachers/${student.user.id}/approve`)
      .set(admin.auth)
      .expect(409);
    expect(await prisma.ledgerAccount.count({ where: { teacherId: student.user.id } })).toBe(1);

    // ustoz endi qayta ariza bera olmaydi
    await request(server()).post('/teachers/apply').set(student.auth).send({ bio: BIO }).expect(403);
  });

  it('rad etilgan ariza sabab bilan qaytadi va qayta topshirilishi mumkin', async () => {
    const admin = await makeUser('ADMIN');
    const student = await makeUser();
    await request(server()).post('/teachers/apply').set(student.auth).send({ bio: BIO }).expect(201);

    await request(server())
      .post(`/admin/teachers/${student.user.id}/reject`)
      .set(admin.auth)
      .send({ reason: 'Tajriba haqida batafsilroq yozing' })
      .expect(200);
    expect(bot.sent.at(-1)?.text).toMatch(/Tajriba haqida/);

    const rejected = await request(server()).get('/teachers/me').set(student.auth).expect(200);
    expect(rejected.body).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Tajriba haqida batafsilroq yozing',
    });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: student.user.id } })).role).toBe(
      'STUDENT',
    );

    const again = await request(server())
      .post('/teachers/apply')
      .set(student.auth)
      .send({ bio: BIO + ' Qo‘shimcha: 3 ta kurs yozganman.' })
      .expect(201);
    expect(again.body.status).toBe('PENDING');
    expect(again.body.rejectionReason).toBeNull();
  });

  it('mavjud bo‘lmagan arizani tasdiqlash 404, noto‘g‘ri id 400', async () => {
    const admin = await makeUser('ADMIN');
    await request(server())
      .post('/admin/teachers/00000000-0000-4000-8000-000000000000/approve')
      .set(admin.auth)
      .expect(404);
    await request(server()).post('/admin/teachers/abc/approve').set(admin.auth).expect(400);
  });
});

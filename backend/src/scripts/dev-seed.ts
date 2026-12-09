/**
 * Lokal sinov uchun demo ma'lumot (faqat ishlab chiqish).
 *   npm run dev:seed            — yaratadi (qayta ishga tushirsa mavjudini o'zgartirmaydi)
 *   npm run dev:seed -- --reset — demo ma'lumotni o'chiradi va qaytadan yaratadi
 *
 * Yaratadi: demo ustoz, demo o'quvchi, ustozlikka ariza bergan foydalanuvchi, e'lon qilingan kurs
 * (haqiqiy ffmpeg konveyeridan o'tgan 2 ta video bilan) va o'quvchining bitta sotuvi (soxta to'lov).
 * Demo telefonlar +99890100000x: haqiqiy foydalanuvchilarga tegmaydi. Faqat DEV_LOGIN=true bilan ishlaydi.
 */
import { TokenService } from '@nestjs/authentication';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { LedgerService } from '../ledger/ledger.service.js';
import { PaymentsService } from '../orders/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { VideoProcessor } from '../video/video-processor.service.js';
import { VideoStorage } from '../video/video-storage.service.js';
import { VideoTranscoder } from '../video/video-transcoder.service.js';
import { VideoConfig } from '../video/video.config.js';
import { devContext } from './dev-context.js';

const PHONES = {
  teacher: '+998901000001',
  student: '+998901000002',
  applicant: '+998901000003',
  newcomer: '+998901000004', // arizasiz o'quvchi (ustozlikka ariza berish oqimi uchun)
  admin: '+998901000005', // demo admin (arizalar va kurslarni tasdiqlash uchun)
  applicantB: '+998901000006', // kutilayotgan ariza (admin tasdiqlash testi uchun)
  applicantC: '+998901000007', // kutilayotgan ariza (admin rad etish testi uchun)
  wallet: '+998901000008', // hamyon (karta orqali to'ldirish) testlari uchun
};
const SLUG = 'demo-python-asoslari';
const PRICE = 150_000n;

// Demo admin va demo foydalanuvchilar faqat aniq ishlab chiqish muhitida yaratiladi
if (process.env.DEV_LOGIN !== 'true') {
  console.error('dev:seed faqat DEV_LOGIN=true (lokal ishlab chiqish) bilan ishlaydi.');
  process.exit(1);
}

const app = await devContext();
const prisma = app.get(PrismaService);
const storage = app.get(VideoStorage);
const transcoder = app.get(VideoTranscoder);
const processor = app.get(VideoProcessor);
const vconfig = app.get(VideoConfig);
const ledger = app.get(LedgerService);
const payments = app.get(PaymentsService);
const tokens = app.get(TokenService);
const config = app.get(ConfigService);

async function reset() {
  const users = await prisma.user.findMany({
    where: { phone: { in: Object.values(PHONES) } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;

  // Demo ustozlarning kurslari: ularga bog'liq hamma narsa (kim sotib olgan bo'lishidan qat'i nazar) o'chadi
  const courseIds = (await prisma.course.findMany({ where: { teacherId: { in: ids } }, select: { id: true } })).map((c) => c.id);
  const foreign = await prisma.enrollment.count({ where: { courseId: { in: courseIds }, userId: { notIn: ids } } });
  if (foreign > 0) {
    console.error(`Diqqat: demo kurslarda demo bo'lmagan foydalanuvchilarning ${foreign} ta yozilishi bor; ular demo kurslar bilan birga o'chiriladi.`);
  }

  const orders = await prisma.order.findMany({
    where: { OR: [{ studentId: { in: ids } }, { courseId: { in: courseIds } }] },
    select: { id: true },
  });
  const orderIds = orders.map((o) => o.id);
  const payouts = await prisma.payout.findMany({ where: { teacherId: { in: ids } }, select: { id: true } });
  const topUps = await prisma.topUp.findMany({ where: { userId: { in: ids } }, select: { id: true, receiptFile: true } });
  const subs = await prisma.subscription.findMany({ where: { teacherId: { in: ids } }, select: { id: true } });
  const videos = await prisma.videoAsset.findMany({
    where: { lesson: { module: { courseId: { in: courseIds } } } },
    select: { id: true },
  });

  await prisma.ledgerTransaction.deleteMany({
    where: {
      OR: [
        { orderId: { in: orderIds } },
        { payoutId: { in: payouts.map((p) => p.id) } },
        { topUpId: { in: topUps.map((t) => t.id) } },
        { subscriptionId: { in: subs.map((x) => x.id) } },
      ],
    },
  });
  await prisma.subscription.deleteMany({ where: { teacherId: { in: ids } } });
  await prisma.topUp.deleteMany({ where: { userId: { in: ids } } });
  const receiptsDir = resolve(config.get<string>('RECEIPTS_DIR') || './storage/receipts');
  await Promise.all(topUps.map((t) => rm(join(receiptsDir, t.receiptFile), { force: true })));
  await prisma.payout.deleteMany({ where: { teacherId: { in: ids } } });
  await prisma.lessonProgress.deleteMany({ where: { userId: { in: ids } } });
  await prisma.review.deleteMany({ where: { OR: [{ userId: { in: ids } }, { courseId: { in: courseIds } }] } });
  await prisma.enrollment.deleteMany({ where: { OR: [{ userId: { in: ids } }, { courseId: { in: courseIds } }] } });
  await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  await prisma.course.deleteMany({ where: { teacherId: { in: ids } } }); // modul, dars, video yozuvlari cascade
  await Promise.all(videos.map((v) => storage.deleteAsset(v.id)));
  await prisma.ledgerAccount.deleteMany({ where: { OR: [{ teacherId: { in: ids } }, { userId: { in: ids } }] } });
  await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  console.error('Demo ma’lumot o‘chirildi.');
}

/** 16 soniyalik 720p sinov videosi (ffmpeg bilan) */
function makeSample(): string {
  const out = join(tmpdir(), `kurshub-demo-${randomUUID()}.mp4`);
  const r = spawnSync(
    vconfig.ffmpeg,
    [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=duration=16:size=1280x720:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=330:duration=16',
      '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out,
    ],
    { windowsHide: true },
  );
  if (r.status !== 0) throw new Error('ffmpeg ishlamadi: sinov videosi yaratilmadi (ffmpeg o‘rnatilganmi?)');
  return out;
}

async function attachVideo(lessonId: string, samplePath: string) {
  const id = randomUUID();
  const dest = storage.incomingPath(id);
  await storage.ensureIncomingDir();
  await copyFile(samplePath, dest);
  const info = await transcoder.probe(dest);
  await prisma.videoAsset.create({
    data: {
      id,
      lessonId,
      sourceBytes: BigInt((await stat(dest)).size),
      durationSec: info.durationSec,
      width: info.width,
      height: info.height,
    },
  });
}

async function seed() {
  const upsertUser = (phone: string, name: string, role: 'TEACHER' | 'STUDENT' | 'ADMIN') =>
    prisma.user.upsert({ where: { phone }, create: { phone, name, role }, update: {} });

  const teacher = await upsertUser(PHONES.teacher, 'Demo Ustoz', 'TEACHER');
  const student = await upsertUser(PHONES.student, 'Demo O‘quvchi', 'STUDENT');
  const applicant = await upsertUser(PHONES.applicant, 'Demo Nomzod', 'STUDENT');
  await upsertUser(PHONES.newcomer, 'Demo Yangi', 'STUDENT');
  const applicantB = await upsertUser(PHONES.applicantB, 'Demo Nomzod 2', 'STUDENT');
  const applicantC = await upsertUser(PHONES.applicantC, 'Demo Nomzod 3', 'STUDENT');
  await upsertUser(PHONES.wallet, 'Demo Hamyon', 'STUDENT');
  await upsertUser(PHONES.admin, 'Demo Admin', 'ADMIN');

  await prisma.teacherProfile.upsert({
    where: { userId: teacher.id },
    create: { userId: teacher.id, status: 'APPROVED', referralCode: 'DEMOTCHR', bio: 'Demo ustoz: Python va ma’lumotlar tahlili.' },
    update: {},
  });
  await ledger.ensureTeacherAccount(teacher.id);
  // Admin ko'rib chiqishi uchun: kutilayotgan ustoz arizasi
  await prisma.teacherProfile.upsert({
    where: { userId: applicant.id },
    create: {
      userId: applicant.id,
      status: 'PENDING',
      referralCode: 'DEMOAPPL',
      bio: 'Men 5 yildan beri veb-dasturlashdan dars beraman va o‘z kurslarimni yaratmoqchiman.',
    },
    update: {},
  });
  for (const [u, code] of [[applicantB, 'DEMOAPPB'], [applicantC, 'DEMOAPPC']] as const) {
    await prisma.teacherProfile.upsert({
      where: { userId: u.id },
      create: { userId: u.id, status: 'PENDING', referralCode: code, bio: 'Men ma’lumotlar tahlili va SQL bo‘yicha 6 yillik tajribaga egaman, kurs yaratmoqchiman.' },
      update: {},
    });
  }
  const category = await prisma.category.upsert({
    where: { slug: 'dasturlash' },
    create: { slug: 'dasturlash', name: 'Dasturlash' },
    update: {},
  });

  let course = await prisma.course.findUnique({ where: { slug: SLUG } });
  if (!course) {
    course = await prisma.course.create({
      data: {
        teacherId: teacher.id,
        categoryId: category.id,
        slug: SLUG,
        title: 'Demo: Python asoslari',
        description:
          'Noldan boshlab Python dasturlash tilini amaliy mashqlar orqali o‘rganasiz. Bu demo kurs lokal sinov uchun yaratilgan.',
        price: PRICE,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        modules: {
          create: [
            {
              title: 'Kirish',
              position: 0,
              lessons: {
                create: [
                  { title: 'Python nima?', position: 0, type: 'TEXT', isFreePreview: true, content: 'Python: oddiy va kuchli dasturlash tili.' },
                  { title: 'Birinchi dastur (bepul ko‘rish)', position: 1, type: 'VIDEO', isFreePreview: true },
                ],
              },
            },
            {
              title: 'Asoslar',
              position: 1,
              lessons: {
                create: [
                  { title: 'O‘zgaruvchilar (pullik)', position: 0, type: 'VIDEO' },
                  { title: 'Amaliy mashq', position: 1, type: 'TEXT', content: 'Mashq: o‘zingiz haqingizda 3 ta o‘zgaruvchi yarating.' },
                ],
              },
            },
          ],
        },
      },
    });

    const videoLessons = await prisma.lesson.findMany({
      where: { type: 'VIDEO', module: { courseId: course.id } },
      orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
    });
    const sample = makeSample();
    try {
      console.error('Videolar HLS ga o‘tkazilmoqda (bir necha soniya)...');
      for (const l of videoLessons) await attachVideo(l.id, sample);
      processor.kick();
      await processor.idle();
    } finally {
      await rm(sample, { force: true });
    }
    // Ishlab turgan server ham o'z navbatidan (har daqiqada) shu videolarni olishi mumkin: shuning uchun
    // faqat o'z navbatimizga emas, bazadagi holatga qarab tayyor bo'lishini kutamiz.
    const inCourse = { lesson: { module: { courseId: course.id } } };
    const deadline = Date.now() + 120_000;
    while (
      (await prisma.videoAsset.count({ where: { ...inCourse, status: { in: ['UPLOADED', 'PROCESSING'] } } })) > 0 &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 1000));
    }
    const bad = await prisma.videoAsset.findMany({ where: { ...inCourse, status: { not: 'READY' } } });
    if (bad.length) {
      throw new Error(`Video tayyor bo'lmadi: ${bad.map((b) => `${b.status}${b.error ? ` (${b.error})` : ''}`).join('; ')}`);
    }
  }

  // Sotuv: soxta to'lov bilan o'quvchi kursni sotib oladi (yozilish + ledger + ustoz daromadi)
  const enrolled = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: student.id, courseId: course.id } },
  });
  if (!enrolled) {
    const order = await prisma.order.create({
      data: { studentId: student.id, courseId: course.id, amount: PRICE, provider: 'MOCK', commissionBps: 2000 },
    });
    await payments.settle({ orderId: order.id, provider: 'MOCK', providerTxnId: `mock-${order.id}`, amount: PRICE });
    // Sotuv 20 kun oldin bo'lgan deb belgilanadi: ushlab turish muddati o'tgan, ustoz yechish so'ray oladi
    await prisma.order.update({ where: { id: order.id }, data: { paidAt: new Date(Date.now() - 20 * 86_400_000) } });
  }

  // Natija
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
  });
  const token = async (id: string) => (await tokens.issue(id, { method: 'dev' })).accessToken;
  const [tTeacher, tStudent, tAdmin] = [await token(teacher.id), await token(student.id), admin ? await token(admin.id) : null];

  const line = '─'.repeat(64);
  console.log(`\n${line}\nDEMO MA'LUMOT TAYYOR\n${line}`);
  console.log(`Kurs:  ${course.title}  (id: ${course.id}, slug: ${course.slug})`);
  for (const l of lessons) {
    console.log(`  dars  ${l.type.padEnd(5)} ${l.isFreePreview ? 'bepul ' : 'pullik'}  ${l.id}  ${l.title}`);
  }
  console.log(`\nFoydalanuvchilar (kirish tokeni 15 daqiqa amal qiladi):`);
  console.log(`  USTOZ     ${PHONES.teacher}\n    ${tTeacher}`);
  console.log(`  O'QUVCHI  ${PHONES.student}  (kursni sotib olgan)\n    ${tStudent}`);
  console.log(`  NOMZOD    ${PHONES.applicant}  (ustoz arizasi kutilmoqda: admin tasdiqlashi uchun)`);
  console.log(`  YANGI     ${PHONES.newcomer}  (arizasiz: ustozlikka ariza berish oqimini sinash uchun)`);
  console.log(`  NOMZOD 2/3 ${PHONES.applicantB}, ${PHONES.applicantC}  (admin uchun kutilayotgan arizalar)`);
  console.log(`  HAMYON    ${PHONES.wallet}  (balans 0: hisobni to'ldirish oqimini sinash uchun)`);
  console.log(`  DEMO ADMIN ${PHONES.admin}`);
  if (tAdmin) console.log(`  ADMIN     ${admin!.phone}\n    ${tAdmin}`);
  console.log(`\nYangi token olish:  npm run dev:token -- "${PHONES.student}"`);
  console.log(`Video ko'rish:      http://localhost:3000/dev/player  (token + pullik/bepul dars ID sini kiriting)`);
  console.log(`Katalog:            http://localhost:3000/catalog/courses\n${line}\n`);
}

try {
  if (process.argv.includes('--reset')) await reset();
  await seed();
} finally {
  await app.close();
}

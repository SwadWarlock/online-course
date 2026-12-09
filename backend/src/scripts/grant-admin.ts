/**
 * Mavjud foydalanuvchiga ADMIN rolini beradi.
 * Foydalanish: npm run admin:grant -- "+998 90 123 45 67"
 * (foydalanuvchi avval Telegram bot orqali kamida bir marta kirgan bo'lishi kerak)
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { normalizeUzPhone } from '../auth/phone.js';

const raw = process.argv[2];
const phone = raw ? normalizeUzPhone(raw) : null;
if (!phone) {
  console.error('Foydalanish: npm run admin:grant -- "+998 90 123 45 67"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL o‘rnatilmagan');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    console.error(`${phone} topilmadi. Avval bot orqali kirib ko‘ring.`);
    process.exitCode = 1;
  } else {
    await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    console.log(`${phone} endi ADMIN.`);
  }
} finally {
  await prisma.$disconnect();
}

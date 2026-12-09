/**
 * Mavjud foydalanuvchi uchun yangi kirish tokeni beradi (faqat ishlab chiqish).
 * Foydalanish: npm run dev:token -- "+998 90 123 45 67" [--json]
 * Token 15 daqiqa amal qiladi. stdout'ga faqat token yoziladi; --json: {accessToken, refreshToken, expiresIn}.
 */
import { TokenService } from '@nestjs/authentication';
import { normalizeUzPhone } from '../auth/phone.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { devContext } from './dev-context.js';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const phoneArg = args.find((a) => !a.startsWith('--'));
const phone = phoneArg ? normalizeUzPhone(phoneArg) : null;
if (!phone) {
  console.error('Foydalanish: npm run dev:token -- "+998 90 123 45 67"');
  process.exit(1);
}

const app = await devContext();
try {
  const user = await app.get(PrismaService).user.findUnique({ where: { phone } });
  if (!user) {
    console.error(`${phone} topilmadi.`);
    process.exitCode = 1;
  } else {
    const pair = await app.get(TokenService).issue(user.id, { method: 'dev' });
    console.error(`${phone} (${user.role}), 15 daqiqa amal qiladi:`);
    console.log(asJson ? JSON.stringify(pair) : pair.accessToken);
  }
} finally {
  await app.close();
}

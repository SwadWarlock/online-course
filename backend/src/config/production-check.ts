export interface ConfigReport {
  /** Xavfli yoki yaroqsiz sozlamalar: production'da ilova ishga tushmaydi */
  errors: string[];
  /** Ishlaydi, lekin tavsiya etilmaydi */
  warnings: string[];
}

const DEV_DB_PASSWORDS = ['kurshub_dev', 'password', 'postgres', 'changeme'];

/**
 * Production muhitida xavfli sozlamalarni ilova ishga tushishidan oldin aniqlaydi.
 * `NODE_ENV !== 'production'` bo'lsa hech narsa tekshirilmaydi.
 */
export function checkProductionConfig(env: NodeJS.ProcessEnv): ConfigReport {
  const report: ConfigReport = { errors: [], warnings: [] };
  if (env.NODE_ENV !== 'production') return report;
  const { errors, warnings } = report;

  const jwt = env.JWT_SECRET ?? '';
  const video = env.VIDEO_TOKEN_SECRET ?? '';
  if (jwt.length < 32) errors.push('JWT_SECRET kamida 32 belgi bo‘lishi kerak');
  if (video.length < 32) errors.push('VIDEO_TOKEN_SECRET kamida 32 belgi bo‘lishi kerak');
  if (jwt && jwt === video) errors.push('JWT_SECRET va VIDEO_TOKEN_SECRET har xil bo‘lishi kerak');

  const db = env.DATABASE_URL ?? '';
  if (!db) errors.push('DATABASE_URL o‘rnatilmagan');
  else if (DEV_DB_PASSWORDS.some((p) => db.includes(`:${p}@`))) {
    errors.push('DATABASE_URL da lokal ishlab chiqish paroli ishlatilgan: kuchli parol qo‘ying');
  }

  if (env.DEV_LOGIN === 'true') errors.push('DEV_LOGIN=true production’da ruxsat etilmaydi');
  if (env.MOCK_PAYMENTS === 'true') errors.push('MOCK_PAYMENTS=true production’da ruxsat etilmaydi');

  if (!env.TELEGRAM_BOT_TOKEN) errors.push('TELEGRAM_BOT_TOKEN o‘rnatilmagan (kirish Telegram bot orqali)');
  if (!env.TELEGRAM_BOT_USERNAME) errors.push('TELEGRAM_BOT_USERNAME o‘rnatilmagan');

  const webhookUrl = env.TELEGRAM_WEBHOOK_URL ?? '';
  const webhookSecret = env.TELEGRAM_WEBHOOK_SECRET ?? '';
  if (webhookUrl && !webhookUrl.startsWith('https://')) errors.push('TELEGRAM_WEBHOOK_URL https:// bilan boshlanishi kerak');
  if (webhookUrl && webhookSecret.length < 16) errors.push('TELEGRAM_WEBHOOK_SECRET kamida 16 belgi bo‘lishi kerak');
  if (!webhookUrl) warnings.push('TELEGRAM_WEBHOOK_URL yo‘q: bot long polling bilan ishlaydi (faqat bitta nusxada, production uchun webhook tavsiya etiladi)');

  if (env.THROTTLE_ENABLED === 'false') warnings.push('THROTTLE_ENABLED=false: tezlik cheklovi o‘chirilgan');
  if (!env.REDIS_URL) warnings.push('REDIS_URL yo‘q: tezlik cheklovi har backend nusxasining xotirasida (bir nechta nusxada umumiy hisob bo‘lmaydi)');
  if (!env.TRUST_PROXY) warnings.push('TRUST_PROXY o‘rnatilmagan: proksi (nginx) orqasida bo‘lsangiz, cheklovlar hamma foydalanuvchini bitta IP deb hisoblaydi');
  if (!(env.PAYMENT_CARD_NUMBER ?? '').trim()) warnings.push('PAYMENT_CARD_NUMBER bo‘sh: foydalanuvchilar hisobni to‘ldira olmaydi');

  return report;
}

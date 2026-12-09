import 'dotenv/config';

/**
 * Ishlab chiqish skriptlari uchun ilova konteksti (HTTP serversiz).
 * Production'da ishlamaydi: bu skriptlar demo ma'lumot yaratadi va token beradi.
 */
export async function devContext() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Bu skript production muhitida ishlamaydi.');
    process.exit(1);
  }
  // Ishlab turgan server bilan bir xil botni ikkinchi marta ishga tushirmaymiz (Telegram 409 konflikti)
  process.env.TELEGRAM_BOT_TOKEN = '';

  // Env o'rnatilgandan KEYIN yuklanadi (ConfigModule import paytida o'qiydi)
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../app.module.js');
  return NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
}

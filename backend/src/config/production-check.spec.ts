import { checkProductionConfig } from './production-check.js';

const good: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: 'a'.repeat(40),
  VIDEO_TOKEN_SECRET: 'b'.repeat(40),
  DATABASE_URL: 'postgresql://app:Zq8vK2mP9xL4@db:5432/kurshub',
  TELEGRAM_BOT_TOKEN: '123:abc',
  TELEGRAM_BOT_USERNAME: 'kurs_bot',
  TELEGRAM_WEBHOOK_URL: 'https://api.example.uz/telegram/webhook',
  TELEGRAM_WEBHOOK_SECRET: 'w'.repeat(24),
  TRUST_PROXY: '1',
  REDIS_URL: 'redis://redis:6379',
  PAYMENT_CARD_NUMBER: '8600 1234 5678 9012',
};

describe('checkProductionConfig', () => {
  it('production bo‘lmasa hech narsa tekshirmaydi', () => {
    expect(checkProductionConfig({ NODE_ENV: 'development', DEV_LOGIN: 'true' })).toEqual({ errors: [], warnings: [] });
    expect(checkProductionConfig({})).toEqual({ errors: [], warnings: [] });
  });

  it('to‘g‘ri sozlangan production xatosiz va ogohlantirishsiz', () => {
    expect(checkProductionConfig(good)).toEqual({ errors: [], warnings: [] });
  });

  it.each([
    ['qisqa JWT kaliti', { JWT_SECRET: 'short' }, /JWT_SECRET kamida 32/],
    ['qisqa video kaliti', { VIDEO_TOKEN_SECRET: 'short' }, /VIDEO_TOKEN_SECRET kamida 32/],
    ['bir xil kalitlar', { VIDEO_TOKEN_SECRET: 'a'.repeat(40) }, /har xil/],
    ['lokal baza paroli', { DATABASE_URL: 'postgresql://kurshub:kurshub_dev@db:5432/kurshub' }, /ishlab chiqish paroli/],
    ['baza yo‘q', { DATABASE_URL: '' }, /DATABASE_URL o‘rnatilmagan/],
    ['DEV_LOGIN', { DEV_LOGIN: 'true' }, /DEV_LOGIN/],
    ['MOCK_PAYMENTS', { MOCK_PAYMENTS: 'true' }, /MOCK_PAYMENTS/],
    ['bot tokeni yo‘q', { TELEGRAM_BOT_TOKEN: '' }, /TELEGRAM_BOT_TOKEN/],
    ['http webhook', { TELEGRAM_WEBHOOK_URL: 'http://x.uz/hook' }, /https/],
    ['qisqa webhook kaliti', { TELEGRAM_WEBHOOK_SECRET: 'short' }, /TELEGRAM_WEBHOOK_SECRET/],
  ])('xato: %s', (_name, patch, pattern) => {
    const { errors } = checkProductionConfig({ ...good, ...patch });
    expect(errors.some((e) => pattern.test(e))).toBe(true);
  });

  it('ogohlantirishlar: webhook, redis, proksi, karta', () => {
    const env = { ...good };
    delete env.TELEGRAM_WEBHOOK_URL;
    delete env.TELEGRAM_WEBHOOK_SECRET;
    delete env.TRUST_PROXY;
    delete env.REDIS_URL;
    env.PAYMENT_CARD_NUMBER = ' ';
    const { errors, warnings } = checkProductionConfig(env);
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(4);
  });
});

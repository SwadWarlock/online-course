import 'dotenv/config';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { PrismaRefreshTokenStore } from './../src/auth/prisma-refresh-token.store.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

/**
 * Paketning rasmiy shartnoma testlari (parallel poygalar bilan) haqiqiy PostgreSQL'ga qarshi:
 * ombor "bitta shartli yozuv" va "oila bekor qilinishi keyin saqlanganlarga ham ta'sir qilishi"
 * qoidalariga rioya qilishini isbotlaydi.
 */
describe('PrismaRefreshTokenStore: @nestjs/authentication shartnomasi', () => {
  const prisma = new PrismaService();

  beforeAll(async () => {
    await prisma.$connect();
  });
  afterAll(async () => {
    // Shartnoma testlari o'z yozuvlarini yaratadi. Ishlab turgan tizimning HAQIQIY sessiyalariga tegmaslik uchun
    // faqat UUID ko'rinishida bo'lmagan foydalanuvchi/oila ID li yozuvlar o'chiriladi (haqiqiylari UUID).
    await prisma.$executeRaw`DELETE FROM refresh_tokens WHERE "userId" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`;
    await prisma.$executeRaw`DELETE FROM revoked_refresh_families WHERE "familyId" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`;
    await prisma.$disconnect();
  });

  const cases = authenticationStoreContract(() => ({ refreshTokens: new PrismaRefreshTokenStore(prisma) }), {
    contracts: ['refreshTokens'],
    concurrent: true,
  });

  it('shartnoma holatlari mavjud', () => {
    if (cases.length === 0) throw new Error('Shartnoma testlari topilmadi');
  });

  for (const c of cases) {
    it(c.name, () => c.run());
  }
});

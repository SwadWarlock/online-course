import { Injectable } from '@nestjs/common';
import { AuthenticationStorage, type RefreshTokenRecord, type RefreshTokenStore } from '@nestjs/authentication';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Bekor qilingan oila yozuvi tokenlarning oxirgi amal qilish muddatidan keyin ham shuncha turadi (zaxira) */
const FALLBACK_REVOKE_MS = 90 * 86_400_000;

/**
 * Refresh tokenlar PostgreSQL'da: server qayta ishga tushsa ham, bir nechta nusxa ishlasa ham
 * sessiyalar saqlanadi. Shartnoma talablari:
 *  - `markRefreshTokenUsed` — BITTA shartli yozuv (parallel chaqiruvlardan faqat bittasi `true` oladi);
 *  - oilani bekor qilish keyin saqlangan tokenlarni ham qamrab oladi (alohida jadval).
 */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(private readonly prisma: PrismaService) {}

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row) return undefined;
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt ? { usedAt: row.usedAt } : {}),
      ...(row.claims ? { claims: row.claims as Record<string, unknown> } : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        familyExpiresAt: record.familyExpiresAt,
        usedAt: record.usedAt ?? null,
        claims: record.claims === undefined ? Prisma.DbNull : (record.claims as Prisma.InputJsonValue),
      },
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const res = await this.prisma.refreshToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: at } });
    return res.count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const latest = await this.prisma.refreshToken.aggregate({ where: { familyId }, _max: { familyExpiresAt: true } });
    const expiresAt = latest._max.familyExpiresAt ?? new Date(Date.now() + FALLBACK_REVOKE_MS);
    await this.prisma.revokedRefreshFamily.createMany({
      data: [{ familyId, revokedAt: new Date(), expiresAt }],
      skipDuplicates: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.revokedRefreshFamily.findUnique({ where: { familyId }, select: { familyId: true } });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    // Foydalanuvchining hozirgi barcha oilalari; keyin boshlangan oilalarga ta'sir qilmaydi
    await this.prisma.$executeRaw`
      INSERT INTO revoked_refresh_families ("familyId", "revokedAt", "expiresAt")
      SELECT "familyId", now(), max("familyExpiresAt")
      FROM refresh_tokens
      WHERE "userId" = ${userId}
      GROUP BY "familyId"
      ON CONFLICT ("familyId") DO NOTHING`;
  }
}

/** Omborni autentifikatsiya modulida ro'yxatdan o'tkazadi (modul ishga tushishidan oldin, konstruktorda). */
@Injectable()
export class RefreshTokenStoreRegistration {
  constructor(store: PrismaRefreshTokenStore, storage: AuthenticationStorage) {
    storage.registerSource({ refreshTokens: store });
  }
}

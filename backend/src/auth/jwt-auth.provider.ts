import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}

/** Har so'rovda foydalanuvchini bazadan oladi: rol o'zgarsa yoki bloklansa darhol kuchga kiradi. */
@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this, { order: 1 });
  }

  async validate({ sub }: JwtClaims) {
    if (!sub) return null;
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    return user && !user.isBlocked ? user : null;
  }
}

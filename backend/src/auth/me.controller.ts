import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CertificatesService } from '../certificates/certificates.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Ism: 2–60 belgi, harflar, probel, tutuq va defis (HTML/maxsus belgilarsiz) */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} 'ʻʼ‘’`.-]{1,59}$/u; // faqat oddiy probel: qator uzilishi va boshqa bo'shliqlar mumkin emas
const updateSchema = z.object({ name: z.string().trim().regex(NAME, 'Ism faqat harflardan iborat bo‘lishi kerak (2–60 belgi)') });

@Controller('me')
export class MeController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly prisma: PrismaService,
    private readonly certificates: CertificatesService,
  ) {}

  @Get()
  @Can.Anyone()
  async me(@CurrentUser() user: User) {
    return {
      balance: Number(await this.ledger.walletBalance(user.id)),
      id: user.id,
      phone: user.phone,
      name: user.name,
      role: user.role,
    };
  }

  /** Profil: foydalanuvchi o'z ismini o'zgartiradi (telefon Telegram orqali tasdiqlangan, o'zgarmaydi) */
  @Patch()
  @Can.Anyone()
  async update(@CurrentUser('id') uid: string, @Body({ schema: updateSchema }) b: z.infer<typeof updateSchema>) {
    const user = await this.prisma.user.update({ where: { id: uid }, data: { name: b.name } });
    await this.certificates.renameStudent(uid, b.name); // berilgan sertifikatlarda ham yangi ism
    return { id: user.id, name: user.name };
  }
}

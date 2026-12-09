import { Body, Controller, HttpCode, Logger, NotFoundException, OnModuleInit, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public, TokenService } from '@nestjs/authentication';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeUzPhone } from './phone.js';
import { M } from '../common/messages.js';

const loginSchema = z.object({ phone: z.string().min(9).max(20) });

/**
 * FAQAT ISHLAB CHIQISH: Telegram botsiz kirish (frontend va avtomatik testlar uchun).
 * Ikki shart bir vaqtda kerak: DEV_LOGIN=true va NODE_ENV production emas.
 * Aks holda marshrut mavjud emasdek (404) javob beradi.
 */
@Public()
@Controller('dev')
export class DevLoginController implements OnModuleInit {
  private readonly logger = new Logger(DevLoginController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  private get enabled() {
    return this.config.get<string>('DEV_LOGIN') === 'true' && process.env.NODE_ENV !== 'production';
  }

  onModuleInit() {
    if (this.config.get<string>('DEV_LOGIN') === 'true' && process.env.NODE_ENV === 'production') {
      throw new Error('DEV_LOGIN=true production muhitida ruxsat etilmaydi');
    }
    if (this.enabled) this.logger.warn('DEV_LOGIN yoqilgan: istalgan foydalanuvchi telefon bilan kira oladi (faqat ishlab chiqish!)');
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>) {
    if (!this.enabled) throw new NotFoundException();
    const phone = normalizeUzPhone(body.phone);
    const user = phone ? await this.prisma.user.findUnique({ where: { phone } }) : null;
    if (!user || user.isBlocked) throw new NotFoundException(M.foydalanuvchiTopilmadi);
    return this.tokens.issue(user.id, { method: 'dev' });
  }
}

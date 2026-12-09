import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  HttpException,
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramApi } from '../telegram/telegram-api.service.js';
import { normalizeUzPhone } from './phone.js';
import { M } from '../common/messages.js';

const LINK_TTL_MS = 10 * 60_000;
const CODE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_CHALLENGES_PER_10_MIN = 5;

function hashCode(challengeId: string, code: string): Buffer {
  return createHash('sha256').update(`${challengeId}:${code}`).digest();
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApi,
    private readonly tokens: TokenService,
  ) {}

  /**
   * 1-qadam: sayt telefon raqamini yuboradi.
   * Javob har doim bir xil: raqam ro'yxatdan o'tgan yoki o'tmaganini oshkor qilmaydi.
   * Raqam egasining Telegrami ulangan bo'lsa, kod botga darhol yuboriladi;
   * aks holda foydalanuvchi botga o'tib raqamini ulashadi.
   */
  async requestLogin(rawPhone: string) {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) throw new BadRequestException(M.telefonRaqamiNotogri);

    const recent = await this.prisma.loginChallenge.count({
      where: { phone, createdAt: { gte: new Date(Date.now() - LINK_TTL_MS) } },
    });
    if (recent >= MAX_CHALLENGES_PER_10_MIN) {
      throw new HttpException(
        'Urinishlar juda ko‘p. Biroz kutib qayta urinib ko‘ring.',
        429,
      );
    }

    const challenge = await this.prisma.loginChallenge.create({
      data: {
        phone,
        linkToken: randomBytes(18).toString('base64url'),
        expiresAt: new Date(Date.now() + LINK_TTL_MS),
      },
    });

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (user?.telegramId && !user.isBlocked) {
      await this.issueCode(challenge.id, user.telegramId);
    }

    return {
      botLink: `https://t.me/${this.telegram.botUsername}?start=${challenge.linkToken}`,
      expiresInSec: LINK_TTL_MS / 1000,
    };
  }

  /** 2-qadam: foydalanuvchi kodni kiritadi. */
  async verifyCode(rawPhone: string, code: string) {
    const fail = () =>
      new UnauthorizedException(M.kodNotogriYokiMuddatiOtgan);

    const phone = normalizeUzPhone(rawPhone);
    if (!phone || !/^\d{6}$/.test(code)) throw fail();

    const challenge = await this.prisma.loginChallenge.findFirst({
      where: {
        phone,
        consumedAt: null,
        codeHash: { not: null },
        codeExpiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw fail();

    // Urinishni atomik hisoblaymiz: parallel so'rovlar bilan 5 dan oshirib bo'lmaydi
    const counted = await this.prisma.loginChallenge.updateMany({
      where: { id: challenge.id, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count === 0) throw fail();

    const expected = Buffer.from(challenge.codeHash!, 'hex');
    const actual = hashCode(challenge.id, code);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw fail();
    }

    // Kod bir marta ishlatiladi
    const consumed = await this.prisma.loginChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count === 0) throw fail();

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user || user.isBlocked) throw fail();

    return this.tokens.issue(user.id, { method: 'telegram' });
  }

  // ───────── Bot tomonidan chaqiriladi ─────────

  /** Bot: /start [linkToken] */
  async onBotStart(fromId: number, chatId: number, linkToken?: string) {
    if (!linkToken) {
      await this.telegram.sendMessage(
        chatId,
        'Salom! Saytda telefon raqamingizni kiriting, so‘ng shu yerga qaytib tasdiqlang.',
      );
      return;
    }

    const challenge = await this.prisma.loginChallenge.findUnique({
      where: { linkToken },
    });
    if (!challenge || challenge.consumedAt || challenge.expiresAt < new Date()) {
      await this.telegram.sendMessage(
        chatId,
        'Havola eskirgan. Saytga qaytib, qaytadan urinib ko‘ring.',
      );
      return;
    }

    await this.prisma.loginChallenge.update({
      where: { id: challenge.id },
      data: { telegramId: String(fromId) },
    });

    // Bu Telegram allaqachon shu raqamga ulangan bo'lsa, qayta tasdiqlash shart emas
    const linked = await this.prisma.user.findFirst({
      where: { phone: challenge.phone, telegramId: String(fromId) },
    });
    if (linked && !linked.isBlocked) {
      await this.issueCode(challenge.id, fromId);
      return;
    }

    await this.telegram.sendMessage(
      chatId,
      'Raqamingizni tasdiqlash uchun pastdagi tugmani bosing.',
      {
        reply_markup: {
          keyboard: [[{ text: '📱 Raqamni yuborish', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      },
    );
  }

  /** Bot: foydalanuvchi o'z kontaktini yubordi */
  async onBotContact(
    fromId: number,
    chatId: number,
    contact: { phone_number: string; user_id?: number },
  ) {
    const removeKeyboard = { reply_markup: { remove_keyboard: true } };

    // Telegram boshqa odamning kontaktini ham yuborishga imkon beradi: faqat o'zinikiga ruxsat
    if (contact.user_id !== fromId) {
      await this.telegram.sendMessage(
        chatId,
        'Iltimos, tugma orqali o‘zingizning raqamingizni yuboring.',
        removeKeyboard,
      );
      return;
    }

    const phone = normalizeUzPhone(contact.phone_number);
    const challenge =
      phone &&
      (await this.prisma.loginChallenge.findFirst({
        where: {
          phone,
          telegramId: String(fromId),
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      }));
    if (!phone || !challenge) {
      await this.telegram.sendMessage(
        chatId,
        'Bu raqam saytda kiritilgan raqamga mos kelmadi yoki so‘rov eskirgan.',
        removeKeyboard,
      );
      return;
    }

    try {
      const user = await this.prisma.user.upsert({
        where: { phone },
        create: { phone, telegramId: String(fromId) },
        update: { telegramId: String(fromId) },
      });
      if (user.isBlocked) throw new Error('blocked');
    } catch (err) {
      // Masalan, bu Telegram boshqa raqamga allaqachon ulangan
      this.logger.warn(`Telegram ulanmadi: ${err instanceof Error ? err.message : err}`);
      await this.telegram.sendMessage(
        chatId,
        'Hisobni ulab bo‘lmadi. Yordam xizmatiga murojaat qiling.',
        removeKeyboard,
      );
      return;
    }

    await this.issueCode(challenge.id, fromId, removeKeyboard);
  }

  /** Bir martalik 6 xonali kod yaratadi va botga yuboradi. */
  private async issueCode(
    challengeId: string,
    telegramId: string | number,
    extra: Record<string, unknown> = {},
  ) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.loginChallenge.update({
      where: { id: challengeId },
      data: {
        codeHash: hashCode(challengeId, code).toString('hex'),
        codeExpiresAt: new Date(Date.now() + CODE_TTL_MS),
        attempts: 0,
      },
    });
    await this.telegram.sendMessage(
      telegramId,
      `KursHub tasdiqlash kodi: ${code}\nKod ${CODE_TTL_MS / 60_000} daqiqa amal qiladi. Uni hech kimga bermang.`,
      extra,
    );
  }
}

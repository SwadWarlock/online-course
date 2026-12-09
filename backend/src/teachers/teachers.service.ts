import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type TeacherStatus, type User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { M } from '../common/messages.js';

// 0, O, 1, I, L kabi chalkash belgilarsiz alifbo
const REFERRAL_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newReferralCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => REFERRAL_ALPHABET[b % REFERRAL_ALPHABET.length]).join('');
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

@Injectable()
export class TeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: TelegramNotifier,
  ) {}

  /** Ustozlikka ariza. Rad etilgan ariza qayta topshirilishi mumkin. */
  async apply(user: User, input: { name?: string; bio: string }) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const existing = await this.prisma.teacherProfile.findUnique({
        where: { userId: user.id },
      });

      if (existing) {
        if (existing.status !== 'REJECTED') {
          throw new ConflictException(M.arizaAllaqachonMavjud);
        }
        // Faqat hali REJECTED bo'lsa qayta ochamiz (parallel so'rovlardan himoya)
        const reopened = await this.prisma.teacherProfile.updateMany({
          where: { userId: user.id, status: 'REJECTED' },
          data: {
            status: 'PENDING',
            bio: input.bio,
            rejectionReason: null,
            reviewedAt: null,
            reviewedById: null,
          },
        });
        if (reopened.count === 0) throw new ConflictException(M.arizaAllaqachonMavjud);
      } else {
        try {
          await this.prisma.teacherProfile.create({
            data: { userId: user.id, bio: input.bio, referralCode: newReferralCode() },
          });
        } catch (err) {
          if (isUniqueViolation(err)) continue; // parallel ariza yoki kod to'qnashuvi: qayta tekshiramiz
          throw err;
        }
      }

      if (input.name) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { name: input.name },
        });
      }
      return this.getOwn(user.id);
    }
    throw new ConflictException(M.arizaYaratibBolmadiQaytaUrinib);
  }

  async getOwn(userId: string) {
    const profile = await this.prisma.teacherProfile.findUnique({
      where: { userId },
    });
    if (!profile) throw new NotFoundException(M.ustozArizasiTopilmadi);
    return {
      status: profile.status,
      bio: profile.bio,
      plan: profile.plan,
      referralCode: profile.referralCode,
      rejectionReason: profile.rejectionReason,
      createdAt: profile.createdAt,
    };
  }

  /** Faqat tasdiqlangan ustoz tanishtiruvini o'zgartira oladi (kutilayotgan/rad etilgan ariza matni arizani o'zgartirib yuboradi) */
  async updateBio(userId: string, bio: string) {
    const res = await this.prisma.teacherProfile.updateMany({ where: { userId, status: 'APPROVED' }, data: { bio } });
    if (res.count === 0) throw new NotFoundException(M.ustozProfiliTopilmadi);
    return this.getOwn(userId);
  }

  // ───────── Admin ─────────

  async listForAdmin(status: TeacherStatus, limit: number) {
    const rows = await this.prisma.teacherProfile.findMany({
      where: { status },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: { user: { select: { id: true, phone: true, name: true } } },
    });
    return rows.map((r) => ({
      userId: r.userId,
      phone: r.user.phone,
      name: r.user.name,
      bio: r.bio,
      status: r.status,
      createdAt: r.createdAt,
    }));
  }

  async approve(adminId: string, teacherId: string) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.teacherProfile.updateMany({
        where: { userId: teacherId, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedAt: new Date(), reviewedById: adminId },
      });
      if (changed.count === 0) await this.throwNotPending(tx, teacherId);

      await tx.user.update({ where: { id: teacherId }, data: { role: 'TEACHER' } });
      // Ustozning pul hisobi (ledger): sotuvlardan tushgan ulush shu yerda yig'iladi
      await tx.ledgerAccount.create({
        data: { type: 'TEACHER_BALANCE', teacherId },
      });
    });

    await this.notifier.notifyUser(
      teacherId,
      'Tabriklaymiz! Ustoz arizangiz tasdiqlandi. Endi kurslaringizni yaratishingiz mumkin.',
    );
    return { userId: teacherId, status: 'APPROVED' as const };
  }

  async reject(adminId: string, teacherId: string, reason?: string) {
    const changed = await this.prisma.teacherProfile.updateMany({
      where: { userId: teacherId, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        rejectionReason: reason ?? null,
        reviewedAt: new Date(),
        reviewedById: adminId,
      },
    });
    if (changed.count === 0) await this.throwNotPending(this.prisma, teacherId);

    await this.notifier.notifyUser(
      teacherId,
      `Ustoz arizangiz rad etildi.${reason ? `\nSabab: ${reason}` : ''}\nMa'lumotlarni to‘g‘rilab, qayta ariza topshirishingiz mumkin.`,
    );
    return { userId: teacherId, status: 'REJECTED' as const };
  }

  private async throwNotPending(
    db: Pick<PrismaService, 'teacherProfile'>,
    teacherId: string,
  ): Promise<never> {
    const profile = await db.teacherProfile.findUnique({ where: { userId: teacherId } });
    if (!profile) throw new NotFoundException(M.ustozArizasiTopilmadi);
    throw new ConflictException(`Ariza allaqachon ko‘rib chiqilgan (${profile.status})`);
  }

}

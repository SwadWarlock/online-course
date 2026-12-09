import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { M } from '../common/messages.js';

// O'xshash belgilarsiz (0/O, 1/I/L): qo'lda yozganda adashmaslik uchun
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 12 belgi, 4-4-4 guruhlarda: "K7M2-9QXA-R4TD" */
export function newCertificateCode(rand: (max: number) => number = randomInt): string {
  const chars = Array.from({ length: 12 }, () => ALPHABET[rand(ALPHABET.length)]!);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join('')).join('-');
}

/** Foydalanuvchi kiritishini kodga keltiradi: bo'shliq/defis/kichik harf farqi qilmaydi */
export function normalizeCertificateCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length !== 12 || [...raw].some((c) => !ALPHABET.includes(c))) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

@Injectable()
export class CertificatesService {
  private readonly log = new Logger(CertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: TelegramNotifier,
  ) {}

  /** Kurs tugatilgan bo'lsa sertifikat beradi (takror chaqirilsa yangisini yaratmaydi). */
  async issueIfCompleted(userId: string, courseId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      include: {
        certificate: true,
        user: { select: { name: true } },
        course: { select: { title: true, teacher: { select: { user: { select: { name: true } } } } } },
      },
    });
    if (!enrollment?.completedAt || enrollment.certificate) return enrollment?.certificate ?? null;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const cert = await this.prisma.certificate.create({
          data: {
            code: newCertificateCode(),
            enrollmentId: enrollment.id,
            userId,
            courseId,
            studentName: enrollment.user.name?.trim() || 'O‘quvchi',
            courseTitle: enrollment.course.title,
            teacherName: enrollment.course.teacher.user.name?.trim() || 'Ustoz',
          },
        });
        await this.notifier.notifyUser(userId, `Tabriklaymiz! «${cert.courseTitle}» kursini tugatdingiz. Sertifikatingiz tayyor: saytdagi «Mening kurslarim» bo'limida.`);
        return cert;
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code !== 'P2002') throw err;
        // enrollmentId bo'yicha to'qnashuv: parallel so'rov allaqachon bergan; kod to'qnashuvi: qayta uriniladi
        const existing = await this.prisma.certificate.findUnique({ where: { enrollmentId: enrollment.id } });
        if (existing) return existing;
      }
    }
    this.log.error(`Sertifikat kodi yaratilmadi (kurs ${courseId}, foydalanuvchi ${userId})`);
    return null;
  }

  /** Ommaviy tekshiruv: faqat sertifikatda ko'rinadigan ma'lumotlar */
  async verify(rawCode: string) {
    const code = normalizeCertificateCode(rawCode);
    if (!code) throw new NotFoundException(M.sertifikatTopilmadi);
    const cert = await this.prisma.certificate.findUnique({ where: { code } });
    if (!cert) throw new NotFoundException(M.sertifikatTopilmadi);
    const course = await this.prisma.course.findUnique({ where: { id: cert.courseId }, select: { slug: true, status: true } });
    return {
      code: cert.code,
      studentName: cert.studentName,
      courseTitle: cert.courseTitle,
      teacherName: cert.teacherName,
      issuedAt: cert.issuedAt,
      courseSlug: course?.status === 'PUBLISHED' ? course.slug : null,
    };
  }

  async listMine(userId: string) {
    const rows = await this.prisma.certificate.findMany({ where: { userId }, orderBy: { issuedAt: 'desc' } });
    return rows.map((c) => ({ code: c.code, courseId: c.courseId, courseTitle: c.courseTitle, issuedAt: c.issuedAt }));
  }

  /** Ism o'zgarsa, berilgan sertifikatlarda ham yangilanadi (rasmiy ism: o'quvchining o'zi belgilaydi) */
  async renameStudent(userId: string, name: string) {
    await this.prisma.certificate.updateMany({ where: { userId }, data: { studentName: name } });
  }
}

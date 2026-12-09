import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NO_RATING, ratingsFor } from './ratings.js';
import { M } from '../common/messages.js';

/** Ko'rsatiladigan ism: faqat birinchi so'z (shaxsiy ma'lumotni ortiqcha ochmaslik uchun) */
function publicName(name: string | null): string {
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first || 'Foydalanuvchi';
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ommaviy: kursning sharhlari (yangilari oldin), cursor bo'yicha sahifalab */
  async listPublic(slug: string, query: { limit: number; cursor?: string }) {
    const course = await this.prisma.course.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { id: true } });
    if (!course) throw new NotFoundException(M.kursTopilmadi);
    const rows = await this.prisma.review.findMany({
      where: { courseId: course.id, hidden: false },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 0 } : {}),
      include: { user: { select: { name: true } } },
    });
    const nextCursor = rows.length > query.limit ? rows.pop()!.id : null;
    const rating = (await ratingsFor(this.prisma, [course.id])).get(course.id) ?? NO_RATING;
    return {
      rating,
      items: rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, author: publicName(r.user.name), createdAt: r.createdAt })),
      nextCursor,
    };
  }

  /** O'quvchining o'z sharhi (yo'q bo'lsa null) va yozish huquqi */
  async mine(userId: string, courseId: string) {
    const [review, enrollment] = await Promise.all([
      this.prisma.review.findUnique({ where: { courseId_userId: { courseId, userId } } }),
      this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } }, select: { id: true } }),
    ]);
    return {
      canReview: Boolean(enrollment),
      review: review ? { id: review.id, rating: review.rating, comment: review.comment, hidden: review.hidden } : null,
    };
  }

  /** Sharh yozish/yangilash: faqat kursga yozilgan o'quvchi, bitta kursga bitta sharh */
  async upsert(userId: string, courseId: string, input: { rating: number; comment?: string | null }) {
    const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (!enrollment) throw new ForbiddenException(M.sharhYozishUchunAvvalKursni);
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { teacherId: true } });
    if (course?.teacherId === userId) throw new ConflictException(M.ozKursingizgaSharhYozibBolmaydi);

    const comment = input.comment?.trim() || null;
    const review = await this.prisma.review.upsert({
      where: { courseId_userId: { courseId, userId } },
      create: { courseId, userId, rating: input.rating, comment },
      update: { rating: input.rating, comment },
    });
    return { id: review.id, rating: review.rating, comment: review.comment, hidden: review.hidden };
  }

  async removeOwn(userId: string, courseId: string) {
    await this.prisma.review.deleteMany({ where: { courseId, userId } });
    return { ok: true };
  }

  // ───────── Admin ─────────

  async listForAdmin(query: { hidden: boolean; limit: number }) {
    const rows = await this.prisma.review.findMany({
      where: { hidden: query.hidden },
      orderBy: { createdAt: 'desc' },
      take: query.limit,
      include: { user: { select: { name: true, phone: true } }, course: { select: { title: true, slug: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      hidden: r.hidden,
      createdAt: r.createdAt,
      author: r.user.name,
      phone: r.user.phone,
      course: r.course.title,
      slug: r.course.slug,
    }));
  }

  async setHidden(id: string, hidden: boolean) {
    const res = await this.prisma.review.updateMany({ where: { id }, data: { hidden } });
    if (res.count === 0) throw new NotFoundException(M.sharhTopilmadi);
    return { id, hidden };
  }
}

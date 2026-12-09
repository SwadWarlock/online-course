import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NO_RATING, ratingsFor } from '../reviews/ratings.js';
import { coverUrl } from './cover-image.js';
import { M } from '../common/messages.js';

/** Ommaviy katalog: faqat e'lon qilingan kurslar. Dars matni va video bu yerda berilmaydi. */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  categories() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, slug: true, name: true },
    });
  }

  async list(query: { q?: string; category?: string; limit: number; cursor?: string }) {
    const rows = await this.prisma.course.findMany({
      where: {
        status: 'PUBLISHED',
        ...(query.q ? { title: { contains: query.q, mode: 'insensitive' as const } } : {}),
        ...(query.category ? { category: { slug: query.category } } : {}),
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
      include: {
        teacher: { include: { user: { select: { name: true } } } },
        category: { select: { slug: true, name: true } },
      },
    });

    // Qo'shimcha (limit+1-chi) qator keyingi sahifaning boshi
    const nextCursor = rows.length > query.limit ? rows.pop()!.id : null;
    const ratings = await ratingsFor(this.prisma, rows.map((c) => c.id));
    return {
      items: rows.map((c) => ({
        rating: ratings.get(c.id) ?? NO_RATING,
        id: c.id,
        slug: c.slug,
        title: c.title,
        price: Number(c.price),
        language: c.language,
        coverUrl: coverUrl(c.coverFile),
        category: c.category,
        teacherName: c.teacher.user.name,
        publishedAt: c.publishedAt,
      })),
      nextCursor,
    };
  }

  async bySlug(slug: string) {
    const course = await this.prisma.course.findFirst({
      where: { slug, status: 'PUBLISHED' },
      include: {
        category: { select: { slug: true, name: true } },
        teacher: { include: { user: { select: { name: true } } } },
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              select: { id: true, title: true, type: true, durationSec: true, isFreePreview: true },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException(M.kursTopilmadi);
    const rating = (await ratingsFor(this.prisma, [course.id])).get(course.id) ?? NO_RATING;

    return {
      rating,
      id: course.id,
      slug: course.slug,
      title: course.title,
      description: course.description,
      price: Number(course.price),
      language: course.language,
      coverUrl: coverUrl(course.coverFile),
      category: course.category,
      publishedAt: course.publishedAt,
      teacher: { name: course.teacher.user.name, bio: course.teacher.bio },
      modules: course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        lessons: m.lessons,
      })),
    };
  }
}

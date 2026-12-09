import type { PrismaService } from '../prisma/prisma.service.js';

export interface Rating {
  /** O'rtacha (1 xonali kasr), sharh yo'q bo'lsa null */
  average: number | null;
  count: number;
}

export const NO_RATING: Rating = { average: null, count: 0 };

/** Bir nechta kurs uchun yashirilmagan sharhlar bo'yicha reyting (bitta so'rov). */
export async function ratingsFor(
  prisma: Pick<PrismaService, 'review'>,
  courseIds: string[],
): Promise<Map<string, Rating>> {
  const map = new Map<string, Rating>();
  if (courseIds.length === 0) return map;
  const rows = await prisma.review.groupBy({
    by: ['courseId'],
    where: { courseId: { in: courseIds }, hidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });
  for (const r of rows) {
    map.set(r.courseId, { average: r._avg.rating === null ? null : Math.round(r._avg.rating * 10) / 10, count: r._count._all });
  }
  return map;
}

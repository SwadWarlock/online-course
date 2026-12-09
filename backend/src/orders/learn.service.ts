import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { coverUrl } from '../courses/cover-image.js';
import { parseStoredQuiz } from '../lesson-content/quiz.js';
import { CertificatesService } from '../certificates/certificates.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { M } from '../common/messages.js';

/** Dars "ko'rildi" hisoblanadigan ulush (davomiyligi ma'lum darslar uchun) */
const COMPLETE_RATIO = 0.9;

export interface CourseProgress {
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

const percentOf = (done: number, total: number) => (total === 0 ? 0 : Math.floor((done / total) * 100));

/** Sotib olingan kurs mazmuni, "mening kurslarim" va dars progressi. */
@Injectable()
export class LearnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly certificates: CertificatesService,
  ) {}

  async myCourses(userId: string) {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        certificate: { select: { code: true } },
        course: {
          select: {
            id: true,
            slug: true,
            title: true,
            coverFile: true,
            teacher: { select: { user: { select: { name: true } } } },
          },
        },
      },
    });
    const progress = await this.progressFor(userId, rows.map((r) => r.course.id));

    return rows.map((e) => ({
      courseId: e.course.id,
      slug: e.course.slug,
      title: e.course.title,
      teacherName: e.course.teacher.user.name,
      coverUrl: coverUrl(e.course.coverFile),
      enrolledAt: e.createdAt,
      completedAt: e.completedAt,
      certificateCode: e.certificate?.code ?? null,
      progress: progress.get(e.course.id)!,
    }));
  }

  /**
   * Kurs mazmuni: yozilgan o'quvchi, kursning ustozi yoki admin uchun.
   * Video faylga havola keyingi bosqichda (imzolangan URL) beriladi, bu yerda yo'q.
   */
  async content(user: User, courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                type: true,
                position: true,
                content: true,
                durationSec: true,
                isFreePreview: true,
                fileName: true,
                fileSize: true,
                quiz: true, // faqat tayyor-yo'qligini bilish uchun; javobga CHIQARILMAYDI (to'g'ri javoblar bor)
                video: { select: { status: true } },
              },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException(M.kursTopilmadi);

    const privileged = user.role === 'ADMIN' || course.teacherId === user.id;
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
    });
    if (!privileged && !enrollment) {
      // E'lon qilinmagan kurs mavjudligini oshkor qilmaymiz
      if (course.status !== 'PUBLISHED') throw new NotFoundException(M.kursTopilmadi);
      throw new ForbiddenException(M.buKursgaKirishUchunAvval);
    }

    // Progress faqat o'quvchi uchun (ustoz/admin ko'rib chiqayotgan bo'lsa yo'q)
    const rows = enrollment
      ? await this.prisma.lessonProgress.findMany({
          where: { userId: user.id, lesson: { module: { courseId } } },
        })
      : [];
    const byLesson = new Map(rows.map((r) => [r.lessonId, r]));

    return {
      id: course.id,
      slug: course.slug,
      title: course.title,
      description: course.description,
      progress: enrollment ? (await this.progressFor(user.id, [courseId])).get(courseId)! : null,
      certificateCode: enrollment
        ? ((await this.prisma.certificate.findUnique({ where: { enrollmentId: enrollment.id }, select: { code: true } }))?.code ?? null)
        : null,
      modules: course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        lessons: m.lessons.map((l) => {
          const p = byLesson.get(l.id);
          const { video, quiz, ...lesson } = l;
          return {
            ...lesson,
            hasQuiz: parseStoredQuiz(quiz) !== null,
            hasVideo: video?.status === 'READY', // ijro havolasi: GET /learn/lessons/:id/video
            progress: enrollment
              ? { watchedSec: p?.watchedSec ?? 0, completed: !!p?.completedAt }
              : null,
          };
        }),
      })),
    };
  }

  /**
   * Dars progressini yangilaydi. Ko'rilgan soniya faqat oshadi (eski/kechikkan so'rov
   * pastroq qiymat yozib yubormasligi uchun), "tugatildi" belgisi qaytmaydi.
   */
  async updateProgress(
    userId: string,
    lessonId: string,
    input: { watchedSec: number; completed?: boolean },
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { module: { select: { courseId: true } } },
    });
    if (!lesson) throw new NotFoundException(M.darsTopilmadi);
    const courseId = lesson.module.courseId;

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (!enrollment) throw new ForbiddenException(M.buKursgaYozilmagansiz);

    // Davomiylikdan oshib ketgan qiymat noto'g'ri mijozdan: kesamiz
    const watched = lesson.durationSec
      ? Math.min(input.watchedSec, lesson.durationSec)
      : input.watchedSec;
    const reached = !!lesson.durationSec && watched >= lesson.durationSec * COMPLETE_RATIO;
    const now = new Date();
    const completedAt = input.completed || reached ? now : null;

    // Atomik: GREATEST va COALESCE parallel so'rovlarda ham orqaga qaytarmaydi
    await this.prisma.$executeRaw`
      INSERT INTO lesson_progress ("userId", "lessonId", "watchedSec", "completedAt", "updatedAt")
      VALUES (${userId}::uuid, ${lessonId}::uuid, ${watched}, ${completedAt}, ${now})
      ON CONFLICT ("userId", "lessonId") DO UPDATE SET
        "watchedSec" = GREATEST(lesson_progress."watchedSec", EXCLUDED."watchedSec"),
        "completedAt" = COALESCE(lesson_progress."completedAt", EXCLUDED."completedAt"),
        "updatedAt" = EXCLUDED."updatedAt"`;

    const saved = await this.prisma.lessonProgress.findUniqueOrThrow({
      where: { userId_lessonId: { userId, lessonId } },
    });
    const summary = (await this.progressFor(userId, [courseId])).get(courseId)!;

    if (summary.totalLessons > 0 && summary.completedLessons >= summary.totalLessons) {
      await this.prisma.enrollment.updateMany({
        where: { userId, courseId, completedAt: null },
        data: { completedAt: now },
      });
      await this.certificates.issueIfCompleted(userId, courseId); // kurs tugadi: sertifikat (takror bermaydi)
    }

    return {
      lessonId,
      watchedSec: saved.watchedSec,
      completed: !!saved.completedAt,
      course: summary,
    };
  }

  /** Har kurs uchun tugatilgan/jami darslar. */
  private async progressFor(userId: string, courseIds: string[]) {
    const result = new Map<string, CourseProgress>();
    if (courseIds.length === 0) return result;

    const [lessons, done] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { module: { courseId: { in: courseIds } } },
        select: { module: { select: { courseId: true } } },
      }),
      this.prisma.lessonProgress.findMany({
        where: {
          userId,
          completedAt: { not: null },
          lesson: { module: { courseId: { in: courseIds } } },
        },
        select: { lesson: { select: { module: { select: { courseId: true } } } } },
      }),
    ]);

    for (const id of courseIds) result.set(id, { completedLessons: 0, totalLessons: 0, percent: 0 });
    for (const l of lessons) result.get(l.module.courseId)!.totalLessons++;
    for (const d of done) result.get(d.lesson.module.courseId)!.completedLessons++;
    for (const p of result.values()) p.percent = percentOf(p.completedLessons, p.totalLessons);
    return result;
  }
}

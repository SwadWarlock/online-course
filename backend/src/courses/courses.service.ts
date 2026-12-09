import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Prisma,
  type Course,
  type CourseStatus,
  type Lesson,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramNotifier } from '../telegram/telegram-notifier.service.js';
import { VideoStorage } from '../video/video-storage.service.js';
import { makeSlug } from './slug.js';

type PrismaErr = Prisma.PrismaClientKnownRequestError;
const isPrismaError = (err: unknown, code: string): err is PrismaErr =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

/** Tahrirlash mumkin bo'lgan holatlar: ko'rib chiqish paytida kontent o'zgarmaydi. */
import { LessonContentService } from '../lesson-content/lesson-content.service.js';
import { parseStoredQuiz } from '../lesson-content/quiz.js';
import { coverUrl } from './cover-image.js';

const EDITABLE: CourseStatus[] = ['DRAFT', 'PUBLISHED'];

export function courseView(c: Course) {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    description: c.description,
    price: Number(c.price), // BigInt JSON'ga o'tmaydi; narx 2^53 dan ancha kichik
    language: c.language,
    coverUrl: coverUrl(c.coverFile),
    categoryId: c.categoryId,
    status: c.status,
    rejectionReason: c.rejectionReason,
    publishedAt: c.publishedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export function lessonView(l: Lesson) {
  return {
    id: l.id,
    title: l.title,
    type: l.type,
    position: l.position,
    content: l.content,
    durationSec: l.durationSec,
    videoAssetId: l.videoAssetId,
    isFreePreview: l.isFreePreview,
    fileName: l.fileName,
    fileSize: l.fileSize,
    hasQuiz: parseStoredQuiz(l.quiz) !== null,
  };
}

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: TelegramNotifier,
    private readonly videoStorage: VideoStorage,
    private readonly lessonContent: LessonContentService,
  ) {}

  // ───────── Kurs ─────────

  async create(
    teacherId: string,
    input: {
      title: string;
      description?: string;
      price: number;
      language: string;
      categoryId?: string;
    },
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const course = await this.prisma.course.create({
          data: {
            teacherId,
            slug: makeSlug(input.title),
            title: input.title,
            description: input.description,
            price: BigInt(input.price),
            language: input.language,
            categoryId: input.categoryId,
          },
        });
        return courseView(course);
      } catch (err) {
        if (isPrismaError(err, 'P2003')) throw new BadRequestException('Kategoriya topilmadi');
        if (isPrismaError(err, 'P2002')) continue; // slug to'qnashuvi: boshqa qo'shimcha bilan qayta
        throw err;
      }
    }
    throw new ConflictException('Kurs yaratib bo‘lmadi, qayta urinib ko‘ring');
  }

  async listMine(teacherId: string) {
    const courses = await this.prisma.course.findMany({
      where: { teacherId },
      orderBy: { createdAt: 'desc' },
    });
    return courses.map(courseView);
  }

  async getMine(teacherId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, teacherId },
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              include: { video: { select: { status: true, error: true, createdAt: true } } }, // ustoz paneli uchun
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Kurs topilmadi');

    // Navbatdagi (UPLOADED) videolar uchun oldinda nechta tugamagan video borligi
    const queue = new Map<string, number>();
    for (const l of course.modules.flatMap((m) => m.lessons)) {
      if (l.video?.status === 'UPLOADED') {
        queue.set(
          l.id,
          await this.prisma.videoAsset.count({
            where: { status: { in: ['UPLOADED', 'PROCESSING'] }, createdAt: { lt: l.video.createdAt } },
          }),
        );
      }
    }

    return {
      ...courseView(course),
      modules: course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: m.lessons.map((l) => ({
          ...lessonView(l),
          video: l.video
            ? {
                status: l.video.status,
                error: l.video.status === 'FAILED' ? l.video.error : null,
                // Navbatda turgan video: oldinda nechta tugamagan video bor
                queueAhead: l.video.status === 'UPLOADED' ? (queue.get(l.id) ?? 0) : null,
              }
            : null,
        })),
      })),
    };
  }

  async update(
    teacherId: string,
    courseId: string,
    input: {
      title?: string;
      description?: string | null;
      price?: number;
      language?: string;
      categoryId?: string | null;
    },
  ) {
    await this.editableCourse(teacherId, courseId);
    try {
      const course = await this.prisma.course.update({
        where: { id: courseId },
        data: {
          title: input.title,
          description: input.description,
          price: input.price === undefined ? undefined : BigInt(input.price),
          language: input.language,
          categoryId: input.categoryId,
        },
      });
      return courseView(course);
    } catch (err) {
      if (isPrismaError(err, 'P2003')) throw new BadRequestException('Kategoriya topilmadi');
      throw err;
    }
  }

  /** DRAFT → IN_REVIEW */
  async submit(teacherId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, teacherId },
      include: { modules: { include: { _count: { select: { lessons: true } } } } },
    });
    if (!course) throw new NotFoundException('Kurs topilmadi');

    const problems: string[] = [];
    if (!course.description || course.description.length < 50) {
      problems.push('Tavsif kamida 50 belgidan iborat bo‘lishi kerak');
    }
    if (!course.modules.some((m) => m._count.lessons > 0)) {
      problems.push('Kamida bitta darsi bor modul kerak');
    }
    // Videosi yo'q yoki hali tayyor bo'lmagan video darslar bilan e'lon qilib bo'lmaydi
    const notReady = await this.prisma.lesson.findMany({
      where: {
        type: 'VIDEO',
        module: { courseId },
        OR: [{ video: null }, { video: { status: { not: 'READY' } } }],
      },
      select: { title: true },
      take: 10,
    });
    for (const l of notReady) problems.push(`«${l.title}» darsida tayyor video yo‘q`);
    const extra = await this.prisma.lesson.findMany({
      where: { module: { courseId }, type: { in: ['FILE', 'QUIZ'] } },
      select: { title: true, type: true, fileKey: true, quiz: true },
    });
    for (const l of extra) {
      if (l.type === 'FILE' && !l.fileKey) problems.push(`«${l.title}» darsida fayl yuklanmagan`);
      if (l.type === 'QUIZ' && !parseStoredQuiz(l.quiz)) problems.push(`«${l.title}» testida savollar yo‘q`);
    }
    if (problems.length) {
      throw new UnprocessableEntityException({ message: problems });
    }

    const changed = await this.prisma.course.updateMany({
      where: { id: courseId, teacherId, status: 'DRAFT' },
      data: { status: 'IN_REVIEW', rejectionReason: null },
    });
    if (changed.count === 0) {
      throw new ConflictException(`Kurs holati ${course.status}: yuborib bo‘lmaydi`);
    }
    return { id: courseId, status: 'IN_REVIEW' as const };
  }

  /** PUBLISHED yoki DRAFT → ARCHIVED (yangi sotuv to'xtaydi) */
  async archive(teacherId: string, courseId: string) {
    const changed = await this.prisma.course.updateMany({
      where: { id: courseId, teacherId, status: { in: ['DRAFT', 'PUBLISHED'] } },
      data: { status: 'ARCHIVED' },
    });
    if (changed.count === 0) {
      await this.editableCourse(teacherId, courseId); // 404 yoki 409
    }
    return { id: courseId, status: 'ARCHIVED' as const };
  }

  // ───────── Modul ─────────

  async addModule(teacherId: string, courseId: string, title: string) {
    await this.editableCourse(teacherId, courseId);
    const module = await this.withNextPosition(async () => {
      const last = await this.prisma.module.aggregate({
        where: { courseId },
        _max: { position: true },
      });
      return this.prisma.module.create({
        data: { courseId, title, position: (last._max.position ?? -1) + 1 },
      });
    });
    return { id: module.id, title: module.title, position: module.position, lessons: [] };
  }

  async renameModule(teacherId: string, moduleId: string, title: string) {
    await this.editableModule(teacherId, moduleId);
    const m = await this.prisma.module.update({ where: { id: moduleId }, data: { title } });
    return { id: m.id, title: m.title, position: m.position };
  }

  async deleteModule(teacherId: string, moduleId: string) {
    await this.editableModule(teacherId, moduleId);
    const videos = await this.prisma.videoAsset.findMany({
      where: { lesson: { moduleId } },
      select: { id: true },
    });
    const files = await this.prisma.lesson.findMany({ where: { moduleId, fileKey: { not: null } }, select: { fileKey: true } });
    await this.prisma.module.delete({ where: { id: moduleId } }); // darslar va video yozuvlari cascade
    await Promise.all(videos.map((v) => this.videoStorage.deleteAsset(v.id)));
    await Promise.all(files.map((f) => this.lessonContent.dropFile(f.fileKey!)));
  }

  async reorderModules(teacherId: string, courseId: string, ids: string[]) {
    await this.editableCourse(teacherId, courseId);
    const existing = await this.prisma.module.findMany({
      where: { courseId },
      select: { id: true },
    });
    this.assertSameSet(existing.map((m) => m.id), ids);

    await this.prisma.$transaction(async (tx) => {
      // (courseId, position) unikal: avval vaqtinchalik manfiy qiymatlar
      for (const [i, id] of ids.entries()) {
        await tx.module.update({ where: { id }, data: { position: -(i + 1) } });
      }
      for (const [i, id] of ids.entries()) {
        await tx.module.update({ where: { id }, data: { position: i } });
      }
    });
    return { ids };
  }

  // ───────── Dars ─────────

  async addLesson(
    teacherId: string,
    moduleId: string,
    input: {
      title: string;
      type: 'VIDEO' | 'TEXT' | 'FILE' | 'QUIZ';
      content?: string;
      durationSec?: number;
      isFreePreview: boolean;
    },
  ) {
    await this.editableModule(teacherId, moduleId);
    const lesson = await this.withNextPosition(async () => {
      const last = await this.prisma.lesson.aggregate({
        where: { moduleId },
        _max: { position: true },
      });
      return this.prisma.lesson.create({
        data: { moduleId, ...input, position: (last._max.position ?? -1) + 1 },
      });
    });
    return lessonView(lesson);
  }

  async updateLesson(
    teacherId: string,
    lessonId: string,
    input: {
      title?: string;
      content?: string | null;
      durationSec?: number | null;
      isFreePreview?: boolean;
    },
  ) {
    await this.editableLesson(teacherId, lessonId);
    const lesson = await this.prisma.lesson.update({ where: { id: lessonId }, data: input });
    return lessonView(lesson);
  }

  async deleteLesson(teacherId: string, lessonId: string) {
    await this.editableLesson(teacherId, lessonId);
    const video = await this.prisma.videoAsset.findUnique({ where: { lessonId } });
    const file = await this.prisma.lesson.findUnique({ where: { id: lessonId }, select: { fileKey: true } });
    await this.prisma.lesson.delete({ where: { id: lessonId } }); // video yozuvi cascade
    if (video) await this.videoStorage.deleteAsset(video.id);
    if (file?.fileKey) await this.lessonContent.dropFile(file.fileKey);
  }

  async reorderLessons(teacherId: string, moduleId: string, ids: string[]) {
    await this.editableModule(teacherId, moduleId);
    const existing = await this.prisma.lesson.findMany({
      where: { moduleId },
      select: { id: true },
    });
    this.assertSameSet(existing.map((l) => l.id), ids);

    await this.prisma.$transaction(async (tx) => {
      for (const [i, id] of ids.entries()) {
        await tx.lesson.update({ where: { id }, data: { position: -(i + 1) } });
      }
      for (const [i, id] of ids.entries()) {
        await tx.lesson.update({ where: { id }, data: { position: i } });
      }
    });
    return { ids };
  }

  // ───────── Admin ─────────

  async listForAdmin(status: CourseStatus, limit: number) {
    const rows = await this.prisma.course.findMany({
      where: { status },
      orderBy: { updatedAt: 'asc' },
      take: limit,
      include: {
        teacher: { include: { user: { select: { name: true, phone: true } } } },
        _count: { select: { modules: true } },
      },
    });
    return rows.map((c) => ({
      ...courseView(c),
      teacher: { id: c.teacherId, name: c.teacher.user.name, phone: c.teacher.user.phone },
      moduleCount: c._count.modules,
    }));
  }

  /** IN_REVIEW → PUBLISHED */
  async publish(courseId: string) {
    const changed = await this.prisma.course.updateMany({
      where: { id: courseId, status: 'IN_REVIEW' },
      data: { status: 'PUBLISHED', publishedAt: new Date(), rejectionReason: null },
    });
    const course = await this.requireAfterTransition(courseId, changed.count);
    await this.notifier.notifyUser(
      course.teacherId,
      `Kursingiz e'lon qilindi: «${course.title}». Endi u katalogda ko‘rinadi.`,
    );
    return { id: courseId, status: 'PUBLISHED' as const };
  }

  /** IN_REVIEW → DRAFT (sabab bilan): ustoz tuzatib qayta yuboradi */
  async reject(courseId: string, reason: string) {
    const changed = await this.prisma.course.updateMany({
      where: { id: courseId, status: 'IN_REVIEW' },
      data: { status: 'DRAFT', rejectionReason: reason },
    });
    const course = await this.requireAfterTransition(courseId, changed.count);
    await this.notifier.notifyUser(
      course.teacherId,
      `Kursingiz «${course.title}» qaytarildi.\nSabab: ${reason}\nTuzatib, qayta yuborishingiz mumkin.`,
    );
    return { id: courseId, status: 'DRAFT' as const };
  }

  async createCategory(input: { name: string; slug: string }) {
    try {
      return await this.prisma.category.create({ data: input });
    } catch (err) {
      if (isPrismaError(err, 'P2002')) throw new ConflictException('Bunday slug mavjud');
      throw err;
    }
  }

  // ───────── Yordamchilar ─────────

  private async requireAfterTransition(courseId: string, changedCount: number) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Kurs topilmadi');
    if (changedCount === 0) {
      throw new ConflictException(`Kurs ko‘rib chiqish holatida emas (${course.status})`);
    }
    return course;
  }

  private async editableCourse(teacherId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, teacherId } });
    if (!course) throw new NotFoundException('Kurs topilmadi'); // boshqaning kursi ham 404
    this.assertEditable(course.status);
    return course;
  }

  private async editableModule(teacherId: string, moduleId: string) {
    const module = await this.prisma.module.findFirst({
      where: { id: moduleId, course: { teacherId } },
      include: { course: { select: { status: true } } },
    });
    if (!module) throw new NotFoundException('Modul topilmadi');
    this.assertEditable(module.course.status);
    return module;
  }

  private async editableLesson(teacherId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { teacherId } } },
      include: { module: { select: { course: { select: { status: true } } } } },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    this.assertEditable(lesson.module.course.status);
    return lesson;
  }

  private assertEditable(status: CourseStatus) {
    if (!EDITABLE.includes(status)) {
      throw new ConflictException(
        status === 'IN_REVIEW'
          ? 'Kurs ko‘rib chiqilmoqda, hozir tahrirlab bo‘lmaydi'
          : 'Arxivlangan kursni tahrirlab bo‘lmaydi',
      );
    }
  }

  private assertSameSet(existing: string[], given: string[]) {
    const ok =
      existing.length === given.length &&
      new Set(given).size === given.length &&
      given.every((id) => existing.includes(id));
    if (!ok) {
      throw new BadRequestException('Ro‘yxat mavjud elementlarning aynan o‘zini o‘z ichiga olishi kerak');
    }
  }

  /** Parallel qo'shishda (parent, position) to'qnashsa qayta urinadi. */
  private async withNextPosition<T>(fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await fn();
      } catch (err) {
        if (isPrismaError(err, 'P2002')) continue;
        throw err;
      }
    }
    throw new ConflictException('Joylashtirib bo‘lmadi, qayta urinib ko‘ring');
  }
}

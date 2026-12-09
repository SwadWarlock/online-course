import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Prisma, User } from '../generated/prisma/client.js';
import { LearnService } from '../orders/learn.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkLessonFile, LESSON_FILE_KEY, MAX_LESSON_FILE_BYTES } from './lesson-file.js';
import { buildQuiz, gradeQuiz, parseStoredQuiz, studentQuiz, teacherQuiz, type QuizInput } from './quiz.js';

const EDITABLE = ['DRAFT', 'PUBLISHED'];

class ByteLimit extends Transform {
  bytes = 0;
  constructor(private readonly max: number) {
    super();
  }
  override _transform(chunk: Buffer, _enc: BufferEncoding, cb: (err?: Error | null, data?: Buffer) => void) {
    this.bytes += chunk.length;
    if (this.bytes > this.max) return cb(new PayloadTooLargeException('Fayl hajmi chegaradan oshdi (eng ko‘pi 50 MB)'));
    cb(null, chunk);
  }
}

/** FILE (yuklab olinadigan material) va QUIZ (test) darslari. */
@Injectable()
export class LessonContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly learn: LearnService,
  ) {}

  private get dir(): string {
    return resolve(this.config.get<string>('LESSON_FILES_DIR') || './storage/files');
  }

  // ───────── Ustoz: fayl ─────────

  async setFile(teacherId: string, lessonId: string, rawName: string, req: Request) {
    const lesson = await this.ownedEditable(teacherId, lessonId);
    if (lesson.type !== 'FILE') throw new BadRequestException('Bu dars fayl turida emas');

    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > MAX_LESSON_FILE_BYTES) {
      throw new PayloadTooLargeException('Fayl hajmi chegaradan oshdi (eng ko‘pi 50 MB)');
    }

    await mkdir(this.dir, { recursive: true });
    const key = `${randomUUID()}.bin`;
    const path = join(this.dir, key);
    const limiter = new ByteLimit(MAX_LESSON_FILE_BYTES);
    try {
      await pipeline(req, limiter, createWriteStream(path, { flags: 'wx' }));
      if (limiter.bytes === 0) throw new BadRequestException('Fayl bo‘sh');

      const head = Buffer.alloc(16);
      const fh = await open(path, 'r');
      try {
        await fh.read(head, 0, 16, 0);
      } finally {
        await fh.close();
      }
      const checked = checkLessonFile(rawName, head);
      if (!checked) throw new BadRequestException('Ruxsat etilgan fayllar: PDF, DOCX, XLSX, PPTX, ZIP, PNG, JPG (nomi va mazmuni mos bo‘lishi kerak)');

      const previous = lesson.fileKey;
      await this.prisma.lesson.update({ where: { id: lessonId }, data: { fileKey: key, fileName: checked.name, fileSize: limiter.bytes } });
      if (previous) await this.dropFile(previous);
      return { fileName: checked.name, fileSize: limiter.bytes };
    } catch (err) {
      await rm(path, { force: true });
      throw err;
    }
  }

  async removeFile(teacherId: string, lessonId: string) {
    const lesson = await this.ownedEditable(teacherId, lessonId);
    if (!lesson.fileKey) return { ok: true };
    await this.prisma.lesson.update({ where: { id: lessonId }, data: { fileKey: null, fileName: null, fileSize: null } });
    await this.dropFile(lesson.fileKey);
    return { ok: true };
  }

  /** Dars/modul o'chirilganda fayllarni diskdan olib tashlash uchun */
  async dropFile(key: string) {
    if (LESSON_FILE_KEY.test(key)) await rm(join(this.dir, key), { force: true });
  }

  // ───────── Ustoz: test ─────────

  async setQuiz(teacherId: string, lessonId: string, input: QuizInput) {
    const lesson = await this.ownedEditable(teacherId, lessonId);
    if (lesson.type !== 'QUIZ') throw new BadRequestException('Bu dars test turida emas');
    const quiz = buildQuiz(input);
    await this.prisma.lesson.update({ where: { id: lessonId }, data: { quiz: quiz as unknown as Prisma.InputJsonValue } });
    return teacherQuiz(quiz);
  }

  async getQuizForTeacher(teacherId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({ where: { id: lessonId, module: { course: { teacherId } } } });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    const quiz = parseStoredQuiz(lesson.quiz);
    return quiz ? teacherQuiz(quiz) : null;
  }

  // ───────── O'quvchi: kirish ─────────

  /** Yozilgan o'quvchi, kurs ustozi yoki admin (e'lon qilinmagan kurs boshqalarga mavjud emasdek) */
  private async accessible(user: User, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { module: { include: { course: { select: { id: true, teacherId: true, status: true } } } } },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    const course = lesson.module.course;
    const privileged = user.role === 'ADMIN' || course.teacherId === user.id;
    const enrolled = privileged
      ? true
      : Boolean(await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { id: true } }));
    if (!enrolled) {
      if (course.status !== 'PUBLISHED') throw new NotFoundException('Dars topilmadi');
      throw new ForbiddenException('Bu darsga kirish uchun avval kursni sotib oling');
    }
    return { lesson, enrolledStudent: !privileged };
  }

  async openFile(user: User, lessonId: string) {
    const { lesson } = await this.accessible(user, lessonId);
    if (lesson.type !== 'FILE' || !lesson.fileKey || !lesson.fileName || !LESSON_FILE_KEY.test(lesson.fileKey)) {
      throw new NotFoundException('Fayl topilmadi');
    }
    const path = join(this.dir, lesson.fileKey);
    if (!(await stat(path).catch(() => null))?.isFile()) throw new NotFoundException('Fayl topilmadi');
    return { stream: new StreamableFile(createReadStream(path)), name: lesson.fileName };
  }

  async quizForStudent(user: User, lessonId: string) {
    const { lesson, enrolledStudent } = await this.accessible(user, lessonId);
    if (lesson.type !== 'QUIZ') throw new BadRequestException('Bu dars test turida emas');
    const quiz = parseStoredQuiz(lesson.quiz);
    if (!quiz) throw new NotFoundException('Test hali tayyor emas');
    const attempts = enrolledStudent
      ? await this.prisma.quizAttempt.findMany({
          where: { userId: user.id, lessonId },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { scorePercent: true, passed: true, createdAt: true },
        })
      : [];
    return {
      ...studentQuiz(quiz),
      canAttempt: enrolledStudent,
      attempts,
      bestPercent: attempts.reduce((m, a) => Math.max(m, a.scorePercent), 0),
      passed: attempts.some((a) => a.passed),
    };
  }

  /** Topshirish: server baholaydi; o'tgan bo'lsa dars tugatilgan hisoblanadi */
  async attempt(user: User, lessonId: string, answers: { questionId: string; optionId: string }[]) {
    const { lesson, enrolledStudent } = await this.accessible(user, lessonId);
    if (!enrolledStudent) throw new ConflictException('Testni faqat kursga yozilgan o‘quvchi topshiradi');
    if (lesson.type !== 'QUIZ') throw new BadRequestException('Bu dars test turida emas');
    const quiz = parseStoredQuiz(lesson.quiz);
    if (!quiz) throw new NotFoundException('Test hali tayyor emas');

    const graded = gradeQuiz(quiz, answers);
    if (!graded) throw new BadRequestException('Barcha savollarga bittadan javob bering');

    await this.prisma.quizAttempt.create({
      data: { userId: user.id, lessonId, scorePercent: graded.scorePercent, passed: graded.passed, answers },
    });
    if (graded.passed) await this.learn.updateProgress(user.id, lessonId, { watchedSec: 0, completed: true });

    return {
      scorePercent: graded.scorePercent,
      passed: graded.passed,
      correctCount: graded.correctCount,
      total: graded.total,
      passPercent: quiz.passPercent,
      results: graded.results,
      // To'g'ri javoblar faqat o'tgandan keyin ochiladi
      ...(graded.passed ? { correctOptionIds: Object.fromEntries(quiz.questions.map((q) => [q.id, q.correctId])) } : {}),
    };
  }

  // ───────── yordamchi ─────────

  private async ownedEditable(teacherId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { teacherId } } },
      include: { module: { select: { course: { select: { status: true } } } } },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    if (!EDITABLE.includes(lesson.module.course.status)) {
      throw new ConflictException('Kurs hozir tahrirlanmaydi (ko‘rib chiqilmoqda yoki arxivlangan)');
    }
    return lesson;
  }
}

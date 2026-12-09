import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CoursePolicy } from '../courses/courses.policy.js';
import type { User } from '../generated/prisma/client.js';
import { LessonContentService } from './lesson-content.service.js';
import { contentDisposition } from './lesson-file.js';
import { quizInputSchema } from './quiz.js';

const idSchema = z.uuid();
const nameQuery = z.object({ name: z.string().trim().min(1).max(200) });
const attemptSchema = z.object({
  answers: z.array(z.object({ questionId: z.string().max(64), optionId: z.string().max(64) })).min(1).max(30),
});

// ───────── Ustoz ─────────

@Controller('lessons')
@Can(CoursePolicy, 'teach')
export class LessonContentTeacherController {
  constructor(private readonly content: LessonContentService) {}

  /** Fayl yuklash: so'rov tanasi to'g'ridan-to'g'ri fayl, nomi `?name=` da (PDF/DOCX/XLSX/PPTX/ZIP/PNG/JPG, ≤ 50 MB) */
  @Put(':id/file')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  setFile(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Query({ schema: nameQuery }) q: z.infer<typeof nameQuery>,
    @Req() req: Request,
  ) {
    return this.content.setFile(uid, id, q.name, req);
  }

  @Delete(':id/file')
  removeFile(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.content.removeFile(uid, id);
  }

  @Put(':id/quiz')
  setQuiz(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Body({ schema: quizInputSchema }) b: z.infer<typeof quizInputSchema>) {
    return this.content.setQuiz(uid, id, b);
  }

  @Get(':id/quiz')
  getQuiz(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.content.getQuizForTeacher(uid, id);
  }
}

// ───────── O'quvchi (yozilgan), ustoz va admin ─────────

@Controller('learn/lessons')
@Can.Anyone() // kirgan foydalanuvchi; kirish huquqi (yozilganlik) servisda tekshiriladi
export class LessonContentLearnController {
  constructor(private readonly content: LessonContentService) {}

  @Get(':id/file')
  @SkipThrottle() // katta fayl yuklab olish; huquq baribir tekshiriladi
  async file(@CurrentUser() user: User, @Param('id', { schema: idSchema }) id: string, @Res({ passthrough: true }) res: Response) {
    const { stream, name } = await this.content.openFile(user, id);
    // Hech qachon brauzerda ochilmaydi/bajarilmaydi: faqat yuklab olinadi
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', contentDisposition(name));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');
    return stream;
  }

  @Get(':id/quiz')
  quiz(@CurrentUser() user: User, @Param('id', { schema: idSchema }) id: string) {
    return this.content.quizForStudent(user, id);
  }

  @Post(':id/quiz/attempts')
  @HttpCode(200)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  attempt(@CurrentUser() user: User, @Param('id', { schema: idSchema }) id: string, @Body({ schema: attemptSchema }) b: z.infer<typeof attemptSchema>) {
    return this.content.attempt(user, id, b.answers);
  }
}

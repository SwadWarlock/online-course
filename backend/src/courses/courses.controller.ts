import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CatalogService } from './catalog.service.js';
import { CoursePolicy } from './courses.policy.js';
import {
  adminListSchema,
  catalogListSchema,
  categorySchema,
  createCourseSchema,
  createLessonSchema,
  idSchema,
  moduleSchema,
  orderSchema,
  rejectSchema,
  updateCourseSchema,
  updateLessonSchema,
} from './courses.schemas.js';
import { CoversService } from './covers.service.js';
import { CoursesService } from './courses.service.js';

type Body_<T extends z.ZodType> = z.infer<T>;

// ───────── Ustoz: kurs ─────────

@Controller('courses')
@Can(CoursePolicy, 'teach')
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly covers: CoversService,
  ) {}

  @Post()
  create(@CurrentUser('id') uid: string, @Body({ schema: createCourseSchema }) b: Body_<typeof createCourseSchema>) {
    return this.courses.create(uid, b);
  }

  // "mine" ":id" dan oldin turishi kerak
  @Get('mine')
  mine(@CurrentUser('id') uid: string) {
    return this.courses.listMine(uid);
  }

  @Get(':id')
  get(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.courses.getMine(uid, id);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateCourseSchema }) b: Body_<typeof updateCourseSchema>,
  ) {
    return this.courses.update(uid, id, b);
  }

  /** Muqova: so'rov tanasi to'g'ridan-to'g'ri rasm (JPEG/PNG/WebP, ≤ 2 MB) */
  @Put(':id/cover')
  setCover(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Req() req: Request) {
    return this.covers.set(uid, id, req);
  }

  @Delete(':id/cover')
  removeCover(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.covers.remove(uid, id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.courses.submit(uid, id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.courses.archive(uid, id);
  }

  @Post(':id/modules')
  addModule(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: moduleSchema }) b: Body_<typeof moduleSchema>,
  ) {
    return this.courses.addModule(uid, id, b.title);
  }

  @Put(':id/modules/order')
  reorderModules(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: orderSchema }) b: Body_<typeof orderSchema>,
  ) {
    return this.courses.reorderModules(uid, id, b.ids);
  }
}

// ───────── Ustoz: modul ─────────

@Controller('modules')
@Can(CoursePolicy, 'teach')
export class ModulesController {
  constructor(private readonly courses: CoursesService) {}

  @Patch(':id')
  rename(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: moduleSchema }) b: Body_<typeof moduleSchema>,
  ) {
    return this.courses.renameModule(uid, id, b.title);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    await this.courses.deleteModule(uid, id);
  }

  @Post(':id/lessons')
  addLesson(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: createLessonSchema }) b: Body_<typeof createLessonSchema>,
  ) {
    return this.courses.addLesson(uid, id, b);
  }

  @Put(':id/lessons/order')
  reorderLessons(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: orderSchema }) b: Body_<typeof orderSchema>,
  ) {
    return this.courses.reorderLessons(uid, id, b.ids);
  }
}

// ───────── Ustoz: dars ─────────

@Controller('lessons')
@Can(CoursePolicy, 'teach')
export class LessonsController {
  constructor(private readonly courses: CoursesService) {}

  @Patch(':id')
  update(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateLessonSchema }) b: Body_<typeof updateLessonSchema>,
  ) {
    return this.courses.updateLesson(uid, id, b);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    await this.courses.deleteLesson(uid, id);
  }
}

// ───────── Admin ─────────

@Controller('admin')
@Can(CoursePolicy, 'moderate')
export class AdminCoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get('courses')
  list(@Query({ schema: adminListSchema }) q: Body_<typeof adminListSchema>) {
    return this.courses.listForAdmin(q.status, q.limit);
  }

  @Post('courses/:id/publish')
  @HttpCode(200)
  publish(@Param('id', { schema: idSchema }) id: string) {
    return this.courses.publish(id);
  }

  @Post('courses/:id/reject')
  @HttpCode(200)
  reject(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: rejectSchema }) b: Body_<typeof rejectSchema>,
  ) {
    return this.courses.reject(id, b.reason);
  }

  @Post('categories')
  createCategory(@Body({ schema: categorySchema }) b: Body_<typeof categorySchema>) {
    return this.courses.createCategory(b);
  }
}

// ───────── Ommaviy katalog ─────────

@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  @Get('courses')
  list(@Query({ schema: catalogListSchema }) q: Body_<typeof catalogListSchema>) {
    return this.catalog.list(q);
  }

  @Get('courses/:slug')
  bySlug(@Param('slug') slug: string) {
    return this.catalog.bySlug(slug);
  }
}

// ───────── Ommaviy rasmlar (muqova) ─────────

@Public()
@SkipThrottle() // sayt rasmlarni o'zi (bitta IP'dan) so'raydi
@Controller('media')
export class MediaController {
  constructor(private readonly covers: CoversService) {}

  /** Fayl nomi hajmga bog'liq emas, mazmun xeshi: o'zgarmas, shuning uchun uzoq keshlanadi */
  @Get('covers/:file')
  async cover(@Param('file') file: string, @Res({ passthrough: true }) res: Response) {
    const stream = await this.covers.file(file);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return stream;
  }
}

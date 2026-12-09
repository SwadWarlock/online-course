import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CoursePolicy } from '../courses/courses.policy.js';
import { ReviewsService } from './reviews.service.js';

const idSchema = z.uuid();
const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).nullish(),
});
const listSchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10), cursor: z.uuid().optional() });
const adminListSchema = z.object({
  hidden: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// ───────── Ommaviy ─────────

@Public()
@Controller('catalog/courses')
export class PublicReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get(':slug/reviews')
  list(@Param('slug') slug: string, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.reviews.listPublic(slug, q);
  }
}

// ───────── O'quvchi ─────────

@Controller('my/reviews')
@Can.Anyone()
export class MyReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get(':courseId')
  mine(@CurrentUser('id') uid: string, @Param('courseId', { schema: idSchema }) courseId: string) {
    return this.reviews.mine(uid, courseId);
  }

  @Put(':courseId')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  put(
    @CurrentUser('id') uid: string,
    @Param('courseId', { schema: idSchema }) courseId: string,
    @Body({ schema: reviewSchema }) b: z.infer<typeof reviewSchema>,
  ) {
    return this.reviews.upsert(uid, courseId, b);
  }

  @Delete(':courseId')
  remove(@CurrentUser('id') uid: string, @Param('courseId', { schema: idSchema }) courseId: string) {
    return this.reviews.removeOwn(uid, courseId);
  }
}

// ───────── Admin ─────────

@Controller('admin/reviews')
@Can(CoursePolicy, 'moderate')
export class AdminReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(@Query({ schema: adminListSchema }) q: z.infer<typeof adminListSchema>) {
    return this.reviews.listForAdmin(q);
  }

  @Post(':id/hide')
  @HttpCode(200)
  hide(@Param('id', { schema: idSchema }) id: string) {
    return this.reviews.setHidden(id, true);
  }

  @Post(':id/unhide')
  @HttpCode(200)
  unhide(@Param('id', { schema: idSchema }) id: string) {
    return this.reviews.setHidden(id, false);
  }
}

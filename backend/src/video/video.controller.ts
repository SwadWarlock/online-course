import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CoursePolicy } from '../courses/courses.policy.js';
import type { User } from '../generated/prisma/client.js';
import { VideoUploadService } from './video-upload.service.js';
import { VideoService } from './video.service.js';

const idSchema = z.uuid();
const fileSchema = z.string().max(80);
const tokenSchema = z.object({ token: z.string().max(1000).optional() });

// ───────── Ustoz ─────────

@Controller('lessons')
@Can(CoursePolicy, 'teach')
export class LessonVideoController {
  constructor(private readonly video: VideoService) {}

  /**
   * Videoni yuklash: so'rov tanasi to'g'ridan-to'g'ri fayl (Content-Type: application/octet-stream).
   * Javob 202: o'tkazish fonda davom etadi, holat `GET /lessons/:id/video` da.
   */
  @Put(':id/video')
  @HttpCode(202)
  upload(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Req() req: Request,
  ) {
    return this.video.upload(uid, id, req);
  }

  @Get(':id/video')
  status(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    return this.video.status(uid, id);
  }

  @Delete(':id/video')
  @HttpCode(204)
  async remove(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string) {
    await this.video.remove(uid, id);
  }
}

// ───────── O'quvchi ─────────

@Controller('learn/lessons')
@Can.Anyone() // ruxsat servisda tekshiriladi (sotib olgan / ustoz / admin / bepul ko'rish)
export class VideoPlaybackController {
  constructor(private readonly video: VideoService) {}

  /** Imzolangan pleylist havolasi. Pleyer (hls.js yoki Safari) shu havolani ochadi. */
  @Get(':lessonId/video')
  @Header('Cache-Control', 'private, no-store')
  playback(@CurrentUser() user: User, @Param('lessonId', { schema: idSchema }) lessonId: string) {
    return this.video.playbackFor(user, lessonId);
  }
}

// ───────── Ommaviy (token bilan himoyalangan) ─────────

/**
 * Pleyer bu manzillarga sarlavhasiz murojaat qiladi, shuning uchun kirish tokeni havolada.
 * Token qisqa muddatli, bitta videoga bog'langan va imzolangan.
 */
@Public()
@SkipThrottle() // segmentlar ko'p va tez so'raladi; kirish token bilan himoyalangan
@Controller('video')
export class VideoDeliveryController {
  constructor(private readonly video: VideoService) {}

  @Get(':assetId/hls/:file')
  async file(
    @Param('assetId', { schema: idSchema }) assetId: string,
    @Param('file', { schema: fileSchema }) file: string,
    @Query({ schema: tokenSchema }) q: z.infer<typeof tokenSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (file.endsWith('.m3u8')) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'private, no-store');
      return this.video.playlist(assetId, file, q.token);
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const segment = await this.video.segment(assetId, file, q.token);
    if ('accel' in segment) {
      // nginx faylni diskdan o'zi beradi; tana bo'sh, sarlavhalarni nginx saqlaydi
      res.setHeader('X-Accel-Redirect', segment.accel);
      res.setHeader('Content-Type', 'video/mp2t');
      return;
    }
    return segment;
  }

  /** AES-128 kaliti: har so'rovda token tekshiriladi, keshlanmaydi. */
  @Get(':assetId/key')
  @Header('Content-Type', 'application/octet-stream')
  @Header('Cache-Control', 'private, no-store')
  key(
    @Param('assetId', { schema: idSchema }) assetId: string,
    @Query({ schema: tokenSchema }) q: z.infer<typeof tokenSchema>,
  ) {
    return this.video.key(assetId, q.token);
  }
}

// ───────── Ustoz: bo'laklab yuklash ─────────

const uploadStartSchema = z.object({
  size: z.number().int().min(1),
  fileName: z.string().trim().min(1).max(200),
});
const offsetSchema = z.object({ offset: z.coerce.number().int().min(0) });

@Controller('lessons/:id/video/uploads')
@Can(CoursePolicy, 'teach')
export class LessonVideoUploadController {
  constructor(private readonly uploads: VideoUploadService) {}

  /** Sessiya boshlash: `{uploadId, chunkSize}`. Keyin har bo'lak `PUT .../:uploadId?offset=N` (tana — xom baytlar). */
  @Post()
  start(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Body({ schema: uploadStartSchema }) b: z.infer<typeof uploadStartSchema>) {
    return this.uploads.start(uid, id, b);
  }

  @Get(':uploadId')
  status(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Param('uploadId', { schema: idSchema }) uploadId: string) {
    return this.uploads.status(uid, id, uploadId);
  }

  @Put(':uploadId')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  chunk(
    @CurrentUser('id') uid: string,
    @Param('id', { schema: idSchema }) id: string,
    @Param('uploadId', { schema: idSchema }) uploadId: string,
    @Query({ schema: offsetSchema }) q: z.infer<typeof offsetSchema>,
    @Req() req: Request,
  ) {
    return this.uploads.chunk(uid, id, uploadId, q.offset, req);
  }

  @Post(':uploadId/complete')
  @HttpCode(202)
  complete(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Param('uploadId', { schema: idSchema }) uploadId: string) {
    return this.uploads.complete(uid, id, uploadId);
  }

  @Delete(':uploadId')
  abort(@CurrentUser('id') uid: string, @Param('id', { schema: idSchema }) id: string, @Param('uploadId', { schema: idSchema }) uploadId: string) {
    return this.uploads.abort(uid, id, uploadId);
  }
}

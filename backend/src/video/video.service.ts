import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  StreamableFile,
} from '@nestjs/common';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { readFile, rm, stat } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Prisma, type CourseStatus, type User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rewritePlaylist } from './hls-playlist.js';
import { VideoProcessor } from './video-processor.service.js';
import { VideoStorage } from './video-storage.service.js';
import { signVideoToken, verifyVideoToken } from './video-token.js';
import { VideoTranscoder } from './video-transcoder.service.js';
import { VideoConfig } from './video.config.js';

const EDITABLE: CourseStatus[] = ['DRAFT', 'PUBLISHED'];

/** Oqimdagi baytlarni sanaydi va chegaradan oshsa to'xtatadi: katta faylni xotiraga yig'maymiz. */
class ByteLimit extends Transform {
  bytes = 0;
  constructor(private readonly max: number) {
    super();
  }
  override _transform(chunk: Buffer, _enc: BufferEncoding, cb: (err?: Error | null, data?: Buffer) => void) {
    this.bytes += chunk.length;
    if (this.bytes > this.max) {
      return cb(new PayloadTooLargeException('Fayl hajmi chegaradan oshdi'));
    }
    cb(null, chunk);
  }
}

@Injectable()
export class VideoService {
  private readonly logger = new Logger(VideoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: VideoConfig,
    private readonly storage: VideoStorage,
    private readonly transcoder: VideoTranscoder,
    private readonly processor: VideoProcessor,
  ) {}

  // ───────── Ustoz ─────────

  /**
   * Videoni oqim sifatida qabul qiladi (butun fayl xotiraga olinmaydi), ffprobe bilan tekshiradi
   * va fonda o'tkazishga qo'yadi. Eski video bo'lsa almashtiriladi.
   */
  async upload(teacherId: string, lessonId: string, req: Request) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { teacherId } } },
      include: { video: true, module: { select: { course: { select: { status: true } } } } },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    if (!EDITABLE.includes(lesson.module.course.status)) {
      throw new ConflictException('Kurs hozir tahrirlanmaydi (ko‘rib chiqilmoqda yoki arxivlangan)');
    }
    if (lesson.type !== 'VIDEO') throw new BadRequestException('Bu dars video turida emas');
    if (lesson.video?.status === 'PROCESSING') {
      throw new ConflictException('Oldingi video hozir qayta ishlanmoqda, tugashini kuting');
    }

    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > this.config.maxUploadBytes) {
      throw new PayloadTooLargeException('Fayl hajmi chegaradan oshdi');
    }

    const assetId = randomUUID();
    const dest = this.storage.incomingPath(assetId);
    await this.storage.ensureIncomingDir();
    const limiter = new ByteLimit(this.config.maxUploadBytes);

    try {
      await pipeline(req, limiter, createWriteStream(dest));
      if (limiter.bytes === 0) throw new BadRequestException('Fayl bo‘sh');

      return await this.finalize(lessonId, lesson.video, assetId, dest, limiter.bytes);
    } catch (err) {
      await rm(dest, { force: true }).catch(() => undefined);
      if (err instanceof Error && !('getStatus' in err) && (err as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE') {
        throw new BadRequestException('Yuklash to‘xtatildi');
      }
      throw err;
    }
  }

  /**
   * Yuklangan fayl diskda tayyor bo'lgach: video ekanini tekshiradi, yozuv yaratadi va o'tkazish navbatiga qo'yadi.
   * Oddiy va bo'laklab yuklash ikkalasi ham shu yerga keladi. Xato bo'lsa chaqiruvchi faylni o'chiradi.
   */
  async finalize(
    lessonId: string,
    previous: { id: string } | null,
    assetId: string,
    dest: string,
    bytes: number,
  ) {
    const info = await this.transcoder.probe(dest).catch(() => {
      throw new BadRequestException('Fayl video emas yoki buzilgan');
    });
    if (info.durationSec > this.config.maxDurationSec) {
      throw new BadRequestException(
        `Video juda uzun (eng ko‘pi ${Math.round(this.config.maxDurationSec / 60)} daqiqa)`,
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        if (previous) await tx.videoAsset.delete({ where: { id: previous.id } });
        await tx.videoAsset.create({
          data: {
            id: assetId,
            lessonId,
            sourceBytes: BigInt(bytes),
            durationSec: info.durationSec,
            width: info.width,
            height: info.height,
          },
        });
        await tx.lesson.update({ where: { id: lessonId }, data: { videoAssetId: null } });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Shu dars uchun boshqa video yuklanmoqda');
      }
      throw err;
    }
    if (previous) await this.storage.deleteAsset(previous.id);

    this.processor.kick();
    return { assetId, status: 'UPLOADED' as const, durationSec: info.durationSec };
  }

  async status(teacherId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { teacherId } } },
      include: { video: true },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    const v = lesson.video;
    if (!v) return { status: 'NONE' as const };
    // Navbat: o'zidan oldin kelgan, hali tugamagan videolar soni (0 = navbat sizniki yoki ishlanmoqda)
    const ahead =
      v.status === 'UPLOADED'
        ? await this.prisma.videoAsset.count({ where: { status: { in: ['UPLOADED', 'PROCESSING'] }, createdAt: { lt: v.createdAt } } })
        : 0;
    return {
      status: v.status,
      queueAhead: v.status === 'UPLOADED' ? ahead : null,
      assetId: v.id,
      durationSec: v.durationSec,
      renditions: v.renditions ? v.renditions.split(',').map(Number) : [],
      error: v.status === 'FAILED' ? v.error : null,
    };
  }

  async remove(teacherId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { teacherId } } },
      include: { video: true, module: { select: { course: { select: { status: true } } } } },
    });
    if (!lesson?.video) throw new NotFoundException('Video topilmadi');
    if (!EDITABLE.includes(lesson.module.course.status)) {
      throw new ConflictException('Kurs hozir tahrirlanmaydi');
    }
    if (lesson.video.status === 'PROCESSING') {
      throw new ConflictException('Video hozir qayta ishlanmoqda');
    }
    await this.prisma.$transaction([
      this.prisma.videoAsset.delete({ where: { id: lesson.video.id } }),
      this.prisma.lesson.update({ where: { id: lessonId }, data: { videoAssetId: null } }),
    ]);
    await this.storage.deleteAsset(lesson.video.id);
  }

  // ───────── O'quvchi: ijro etish ruxsati ─────────

  /**
   * Ruxsat bo'lsa qisqa muddatli imzolangan pleylist havolasini beradi.
   * Ruxsat: sotib olgan o'quvchi, kursning ustozi, admin yoki e'lon qilingan kursdagi bepul ko'rish darsi.
   */
  async playbackFor(user: User, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        video: true,
        module: { select: { courseId: true, course: { select: { teacherId: true, status: true } } } },
      },
    });
    if (!lesson) throw new NotFoundException('Dars topilmadi');
    const course = lesson.module.course;

    const privileged = user.role === 'ADMIN' || course.teacherId === user.id;
    const freePreview = lesson.isFreePreview && course.status === 'PUBLISHED';
    const enrolled =
      privileged ||
      freePreview ||
      !!(await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId: lesson.module.courseId } },
      }));
    if (!enrolled) {
      if (course.status !== 'PUBLISHED') throw new NotFoundException('Dars topilmadi');
      throw new ForbiddenException('Bu videoni ko‘rish uchun kursni sotib oling');
    }

    if (!lesson.video) throw new NotFoundException('Bu darsda video yo‘q');
    if (lesson.video.status !== 'READY') {
      throw new ConflictException('Video hali tayyor emas, birozdan keyin urinib ko‘ring');
    }

    const expires = Math.floor(Date.now() / 1000) + this.config.tokenTtlSec;
    const token = signVideoToken({ a: lesson.video.id, u: user.id, e: expires }, this.config.tokenSecret);
    return {
      playlistUrl: `/video/${lesson.video.id}/hls/master.m3u8?token=${token}`,
      expiresAt: new Date(expires * 1000).toISOString(),
      durationSec: lesson.video.durationSec,
    };
  }

  // ───────── Ommaviy: fayllarni berish (token bilan) ─────────

  private authorize(assetId: string, token: string | undefined) {
    const claims = verifyVideoToken(token, assetId, this.config.tokenSecret);
    if (!claims) throw new ForbiddenException('Havola yaroqsiz yoki muddati tugagan');
    return claims;
  }

  /** Pleylist: tokenlar va kalit manzili o'rniga qo'yilgan holda. */
  async playlist(assetId: string, file: string, token: string | undefined) {
    this.authorize(assetId, token);
    const path = this.storage.hlsFile(assetId, file);
    if (!path || !file.endsWith('.m3u8')) throw new NotFoundException();
    const text = await readFile(path, 'utf8').catch(() => null);
    if (text === null) throw new NotFoundException();
    return rewritePlaylist(text, {
      token: token!,
      keyUrl: `/video/${assetId}/key?token=${token}`,
    });
  }

  /**
   * Segment: token tekshiriladi, fayl mavjudligi aniqlanadi. nginx sozlangan bo'lsa (`VIDEO_ACCEL_PREFIX`)
   * baytlarni nginx beradi (`accel`), aks holda backendning o'zi oqim bilan beradi.
   */
  async segment(
    assetId: string,
    file: string,
    token: string | undefined,
  ): Promise<StreamableFile | { accel: string }> {
    this.authorize(assetId, token);
    const path = this.storage.hlsFile(assetId, file);
    if (!path || !file.endsWith('.ts')) throw new NotFoundException();
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) throw new NotFoundException();

    const prefix = this.config.accelPrefix;
    if (prefix) return { accel: `${prefix}/${assetId}/hls/${file}` }; // assetId va file allaqachon tekshirilgan
    return new StreamableFile(createReadStream(path), { type: 'video/mp2t', length: info.size });
  }

  async key(assetId: string, token: string | undefined): Promise<StreamableFile> {
    const claims = this.authorize(assetId, token);
    const key = await this.storage.readKey(assetId).catch(() => null);
    if (!key) throw new NotFoundException();
    this.logger.debug(`Kalit berildi: video=${assetId} user=${claims.u}`);
    // Buffer qaytarilsa Nest uni JSON qilib yuboradi: xom baytlar uchun StreamableFile kerak
    return new StreamableFile(key, { type: 'application/octet-stream', length: key.length });
  }
}

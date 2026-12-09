import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Request } from 'express';
import { createWriteStream } from 'node:fs';
import { rm, stat, writeFile } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { CourseStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { VideoStorage } from './video-storage.service.js';
import { VideoConfig } from './video.config.js';
import { VideoService } from './video.service.js';

const SESSION_TTL_MS = 24 * 3_600_000;
const EDITABLE: CourseStatus[] = ['DRAFT', 'PUBLISHED'];

class ChunkLimit extends Transform {
  bytes = 0;
  constructor(private readonly max: number) {
    super();
  }
  override _transform(chunk: Buffer, _enc: BufferEncoding, cb: (err?: Error | null, data?: Buffer) => void) {
    this.bytes += chunk.length;
    if (this.bytes > this.max) return cb(new PayloadTooLargeException('Bo‘lak juda katta'));
    cb(null, chunk);
  }
}

/**
 * Bo'laklab yuklash: katta video 8 MB lik bo'laklarda yuboriladi. Uzilib qolsa (tarmoq, sahifa yopilishi)
 * yuklash qolgan joyidan davom etadi: server nechta bayt qabul qilganini biladi (`received`).
 * Har bo'lak qisqa so'rov, shuning uchun uzoq so'rov muddati (5 daqiqa) muammosi yo'q.
 */
@Injectable()
export class VideoUploadService {
  private readonly log = new Logger(VideoUploadService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: VideoConfig,
    private readonly storage: VideoStorage,
    private readonly video: VideoService,
  ) {}

  private async lessonFor(teacherId: string, lessonId: string) {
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
    return lesson;
  }

  private async session(teacherId: string, lessonId: string, uploadId: string) {
    const s = await this.prisma.videoUpload.findFirst({ where: { id: uploadId, lessonId, teacherId } });
    if (!s) throw new NotFoundException('Yuklash sessiyasi topilmadi (muddati tugagan bo‘lishi mumkin)');
    return s;
  }

  /** Yangi sessiya boshlaydi; shu darsdagi eski tugallanmagan sessiya o'chiriladi. */
  async start(teacherId: string, lessonId: string, input: { size: number; fileName: string }) {
    await this.lessonFor(teacherId, lessonId);
    if (input.size > this.config.maxUploadBytes) throw new PayloadTooLargeException('Fayl hajmi chegaradan oshdi');

    const old = await this.prisma.videoUpload.findUnique({ where: { lessonId } });
    if (old) await this.discard(old.id);

    await this.storage.ensureIncomingDir();
    const created = await this.prisma.videoUpload.create({
      data: { lessonId, teacherId, fileName: input.fileName.slice(0, 200), size: BigInt(input.size) },
    });
    await writeFile(this.storage.incomingPath(created.id), '');
    return { uploadId: created.id, chunkSize: this.config.chunkBytes, received: 0, size: input.size };
  }

  async status(teacherId: string, lessonId: string, uploadId: string) {
    const s = await this.session(teacherId, lessonId, uploadId);
    return { uploadId: s.id, received: Number(s.received), size: Number(s.size), chunkSize: this.config.chunkBytes };
  }

  /**
   * Bo'lak qabul qiladi: `offset` serverdagi `received` ga teng bo'lishi shart. Mos kelmasa 409 va haqiqiy
   * `received` qaytadi (mijoz o'sha joydan davom etadi). Muvaffaqiyatli yozilgandan keyingina `received` oshadi.
   */
  async chunk(teacherId: string, lessonId: string, uploadId: string, offset: number, req: Request) {
    const s = await this.session(teacherId, lessonId, uploadId);
    const size = Number(s.size);
    const received = Number(s.received);
    if (offset !== received) {
      throw new HttpException({ statusCode: 409, message: 'Bo‘lak joyi mos kelmadi', received }, 409);
    }
    const remaining = size - received;
    if (remaining <= 0) throw new ConflictException('Fayl to‘liq yuklangan: yakunlang');

    const declared = Number(req.headers['content-length']);
    const max = Math.min(this.config.chunkBytes, remaining);
    if (Number.isFinite(declared) && declared > max) throw new PayloadTooLargeException('Bo‘lak juda katta');

    const limiter = new ChunkLimit(max);
    try {
      // r+ : mavjud faylning aynan `offset` joyidan yozadi (uzilgan bo'lakning qoldig'ini ustidan yozadi)
      await pipeline(req, limiter, createWriteStream(this.storage.incomingPath(uploadId), { flags: 'r+', start: offset }));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE') {
        throw new BadRequestException('Bo‘lak yuborish to‘xtatildi: qayta urinib ko‘ring');
      }
      throw err;
    }
    if (limiter.bytes === 0) throw new BadRequestException('Bo‘lak bo‘sh');

    const next = received + limiter.bytes;
    // Shartli yangilash: parallel takror so'rov ikki marta sanamasin
    const upd = await this.prisma.videoUpload.updateMany({ where: { id: uploadId, received: BigInt(received) }, data: { received: BigInt(next) } });
    if (upd.count === 0) {
      const fresh = await this.session(teacherId, lessonId, uploadId);
      throw new HttpException({ statusCode: 409, message: 'Bo‘lak joyi mos kelmadi', received: Number(fresh.received) }, 409);
    }
    return { received: next, size, done: next === size };
  }

  /** Hamma baytlar kelgach: video ekanini tekshiradi va o'tkazish navbatiga qo'yadi (oddiy yuklash bilan bir xil yo'l). */
  async complete(teacherId: string, lessonId: string, uploadId: string) {
    const s = await this.session(teacherId, lessonId, uploadId);
    const size = Number(s.size);
    if (Number(s.received) !== size) {
      throw new HttpException({ statusCode: 409, message: 'Fayl hali to‘liq yuklanmagan', received: Number(s.received) }, 409);
    }
    const path = this.storage.incomingPath(uploadId);
    const onDisk = (await stat(path).catch(() => null))?.size;
    if (onDisk !== size) {
      await this.discard(uploadId);
      throw new BadRequestException('Yuklangan fayl hajmi mos kelmadi: qaytadan yuklang');
    }

    const lesson = await this.lessonFor(teacherId, lessonId);
    try {
      const result = await this.video.finalize(lessonId, lesson.video, uploadId, path, size);
      await this.prisma.videoUpload.deleteMany({ where: { id: uploadId } }); // fayl endi video yozuviga tegishli
      return result;
    } catch (err) {
      await this.discard(uploadId); // video emas/juda uzun/band: fayl va sessiya o'chadi
      throw err;
    }
  }

  async abort(teacherId: string, lessonId: string, uploadId: string) {
    await this.session(teacherId, lessonId, uploadId);
    await this.discard(uploadId);
    return { ok: true };
  }

  private async discard(uploadId: string) {
    await this.prisma.videoUpload.deleteMany({ where: { id: uploadId } });
    await rm(this.storage.incomingPath(uploadId), { force: true }).catch(() => undefined);
  }

  /** Tashlab ketilgan sessiyalar (24 soatdan beri harakatsiz) va ularning qisman fayllari */
  @Cron(CronExpression.EVERY_HOUR)
  async purgeStale() {
    const stale = await this.prisma.videoUpload.findMany({ where: { updatedAt: { lt: new Date(Date.now() - SESSION_TTL_MS) } }, select: { id: true } });
    for (const s of stale) await this.discard(s.id);
    if (stale.length) this.log.log(`Tashlab ketilgan ${stale.length} ta yuklash sessiyasi tozalandi`);
  }
}

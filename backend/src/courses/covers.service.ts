import { BadRequestException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { readLimitedBody } from '../wallet/read-body.js';
import { COVER_FILE, coverFileName, coverUrl, MAX_COVER_BYTES } from './cover-image.js';
import { M } from '../common/messages.js';

/** Kurs muqovasi: ustoz yuklaydi (JPEG/PNG/WebP, ≤ 2 MB), hamma ko'radi. */
@Injectable()
export class CoversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get dir(): string {
    return resolve(this.config.get<string>('COVERS_DIR') || './storage/covers');
  }

  async set(teacherId: string, courseId: string, req: Request) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, teacherId } });
    if (!course) throw new NotFoundException(M.kursTopilmadi); // boshqaning kursi ham 404
    if (course.status === 'IN_REVIEW' || course.status === 'ARCHIVED') {
      throw new BadRequestException(M.buHolatdagiKursniTahrirlabBolmaydi);
    }

    const body = await readLimitedBody(req, MAX_COVER_BYTES);
    const file = coverFileName(body);
    if (!file) throw new BadRequestException(M.faqatJpegPngYokiWebp);

    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, file.name), body); // xesh bir xil bo'lsa, mazmun ham bir xil
    await this.prisma.course.update({ where: { id: courseId }, data: { coverFile: file.name } });
    if (course.coverFile && course.coverFile !== file.name) await this.dropIfUnused(course.coverFile);
    return { coverUrl: coverUrl(file.name) };
  }

  async remove(teacherId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, teacherId } });
    if (!course) throw new NotFoundException(M.kursTopilmadi);
    if (course.coverFile) {
      await this.prisma.course.update({ where: { id: courseId }, data: { coverFile: null } });
      await this.dropIfUnused(course.coverFile);
    }
    return { coverUrl: null };
  }

  /** Ommaviy: fayl nomi qat'iy shaklda bo'lishi shart */
  async file(name: string): Promise<StreamableFile> {
    if (!COVER_FILE.test(name)) throw new NotFoundException();
    const type = name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const path = join(this.dir, name);
    if (!(await stat(path).catch(() => null))?.isFile()) throw new NotFoundException();
    const stream = createReadStream(path);
    return new StreamableFile(stream, { type });
  }

  private async dropIfUnused(name: string) {
    if (!COVER_FILE.test(name)) return;
    const still = await this.prisma.course.count({ where: { coverFile: name } });
    if (still === 0) await rm(join(this.dir, name), { force: true });
  }
}

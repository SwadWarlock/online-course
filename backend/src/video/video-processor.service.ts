import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { VideoStorage } from './video-storage.service.js';
import { VideoTranscoder } from './video-transcoder.service.js';

const STALE_MS = 45 * 60_000; // PROCESSING shundan uzoq tursa, server o'chib qolgan deb hisoblanadi
const MAX_ATTEMPTS = 3;

/**
 * Video o'tkazish navbati. Holat bazada (UPLOADED → PROCESSING → READY/FAILED), shuning uchun
 * server qayta ishga tushsa ish yo'qolmaydi. Bir vaqtda bitta video (ffmpeg CPU'ni to'ldiradi).
 */
@Injectable()
export class VideoProcessor {
  private readonly logger = new Logger(VideoProcessor.name);
  private running: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly transcoder: VideoTranscoder,
    private readonly storage: VideoStorage,
  ) {}

  /** Navbatni ishga tushiradi (allaqachon ishlayotgan bo'lsa yangisini ochmaydi). */
  kick(): void {
    if (this.running) return;
    this.running = this.loop()
      .catch((err) => this.logger.error(`Navbat xatosi: ${String(err)}`))
      .finally(() => {
        this.running = null;
      });
  }

  /** Joriy ishlar tugashini kutadi (testlar va o'chirish uchun). */
  async idle(): Promise<void> {
    while (this.running) await this.running;
  }

  /** Server qayta ishga tushgandan keyin ham, qotib qolgan ishlarni ham oladi. */
  @Cron(CronExpression.EVERY_MINUTE)
  poll() {
    this.kick();
  }

  private async loop() {
    for (;;) {
      const asset = await this.claimNext();
      if (!asset) return;
      await this.process(asset.id);
    }
  }

  /** Keyingi ishni "band qiladi": updateMany shartli, shuning uchun ikki jarayon bitta ishni olmaydi. */
  private async claimNext(): Promise<{ id: string } | null> {
    const staleBefore = new Date(Date.now() - STALE_MS);
    const candidate = await this.prisma.videoAsset.findFirst({
      where: {
        OR: [
          { status: 'UPLOADED' },
          { status: 'PROCESSING', startedAt: { lt: staleBefore }, attempts: { lt: MAX_ATTEMPTS } },
        ],
      },
      orderBy: { createdAt: 'asc' },
    });
    if (!candidate) return null;

    const claimed = await this.prisma.videoAsset.updateMany({
      where: {
        id: candidate.id,
        status: candidate.status,
        updatedAt: candidate.updatedAt,
      },
      data: { status: 'PROCESSING', startedAt: new Date(), attempts: { increment: 1 }, error: null },
    });
    return claimed.count === 1 ? candidate : this.claimNext();
  }

  private async process(assetId: string) {
    const started = Date.now();
    try {
      const source = this.storage.incomingPath(assetId);
      const info = await this.transcoder.probe(source);
      const { renditions } = await this.transcoder.transcode(assetId, source, info);
      const top = renditions[renditions.length - 1];

      await this.prisma.$transaction(async (tx) => {
        const asset = await tx.videoAsset.update({
          where: { id: assetId },
          data: {
            status: 'READY',
            readyAt: new Date(),
            durationSec: info.durationSec,
            width: top.width,
            height: top.height,
            renditions: renditions.map((r) => r.height).join(','),
            error: null,
          },
        });
        await tx.lesson.update({
          where: { id: asset.lessonId },
          data: { videoAssetId: asset.id, durationSec: info.durationSec },
        });
      });
      await this.storage.deleteSource(assetId);
      this.logger.log(`Video tayyor: ${assetId} (${Math.round((Date.now() - started) / 1000)}s)`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Video o'tkazilmadi ${assetId}: ${message}`);
      // Dars/video o'chirilgan bo'lishi mumkin: updateMany xato bermaydi
      await this.prisma.videoAsset.updateMany({
        where: { id: assetId },
        data: { status: 'FAILED', error: message.slice(0, 500) },
      });
      await this.storage.deleteAsset(assetId);
    }
  }
}

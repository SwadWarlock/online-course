import { Injectable } from '@nestjs/common';
import { mkdir, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isSafeHlsFile } from './hls-playlist.js';
import { VideoConfig } from './video.config.js';

/**
 * Video fayllarining diskdagi joylashuvi. Serverga chiqqanda bu qatlam S3-mos
 * saqlashga almashtiriladi; boshqa kod shu klass orqali ishlaydi.
 *
 *   <root>/_incoming/<id>.src      yuklangan asl fayl (o'tkazilgach o'chiriladi)
 *   <root>/<id>/hls/               ommaviy qism: pleylist va shifrlangan segmentlar
 *   <root>/<id>/secret/            kalit: HECH QACHON to'g'ridan-to'g'ri berilmaydi
 */
@Injectable()
export class VideoStorage {
  constructor(private readonly config: VideoConfig) {}

  incomingPath(assetId: string) {
    return join(this.config.storageDir, '_incoming', `${assetId}.src`);
  }

  assetDir(assetId: string) {
    return join(this.config.storageDir, assetId);
  }

  hlsDir(assetId: string) {
    return join(this.assetDir(assetId), 'hls');
  }

  secretDir(assetId: string) {
    return join(this.assetDir(assetId), 'secret');
  }

  async ensureIncomingDir() {
    await mkdir(join(this.config.storageDir, '_incoming'), { recursive: true });
  }

  async prepareAsset(assetId: string) {
    await rm(this.assetDir(assetId), { recursive: true, force: true });
    await mkdir(this.hlsDir(assetId), { recursive: true });
    await mkdir(this.secretDir(assetId), { recursive: true });
  }

  /** HLS fayl yo'li; nom xavfsiz bo'lmasa null (yo'l bosib o'tish va maxfiy fayllardan himoya). */
  hlsFile(assetId: string, name: string): string | null {
    return isSafeHlsFile(name) ? join(this.hlsDir(assetId), name) : null;
  }

  readKey(assetId: string): Promise<Buffer> {
    return readFile(join(this.secretDir(assetId), 'key.bin'));
  }

  async deleteSource(assetId: string) {
    await rm(this.incomingPath(assetId), { force: true });
  }

  /** Videoning barcha fayllarini o'chiradi (xato bo'lsa jarayonni to'xtatmaydi). */
  async deleteAsset(assetId: string) {
    await Promise.all([
      rm(this.assetDir(assetId), { recursive: true, force: true }),
      rm(this.incomingPath(assetId), { force: true }),
    ]).catch(() => undefined);
  }
}

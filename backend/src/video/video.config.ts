import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';

@Injectable()
export class VideoConfig implements OnModuleInit {
  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    // Kuchsiz kalit bilan ilovani umuman ishga tushirmaymiz
    if (this.tokenSecret.length < 32) {
      throw new Error('VIDEO_TOKEN_SECRET kamida 32 belgi bo‘lishi kerak');
    }
  }

  get tokenSecret(): string {
    return this.config.get<string>('VIDEO_TOKEN_SECRET') ?? '';
  }

  get storageDir(): string {
    return resolve(this.config.get<string>('VIDEO_STORAGE_DIR') || './storage/video');
  }

  get maxUploadBytes(): number {
    return this.int('VIDEO_MAX_UPLOAD_MB', 2048) * 1024 * 1024;
  }

  get maxDurationSec(): number {
    return this.int('VIDEO_MAX_DURATION_MIN', 240) * 60;
  }

  get tokenTtlSec(): number {
    return this.int('VIDEO_TOKEN_TTL_MIN', 360) * 60;
  }

  /** Sozlangan sifatlar, balandlik bo'yicha o'sish tartibida (masalan 360, 720). */
  get renditions(): number[] {
    const list = (this.config.get<string>('VIDEO_RENDITIONS') || '360,720')
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 144 && n <= 2160);
    return [...new Set(list.length ? list : [360, 720])].sort((a, b) => a - b);
  }

  /**
   * Production'da segmentlarni nginx beradi: token tekshirilgach backend faqat `X-Accel-Redirect: <prefix>/<id>/hls/<fayl>`
   * sarlavhasini qaytaradi, baytlarni nginx diskdan uzatadi (Node band bo'lmaydi). Prefiks nginx'dagi
   * `internal` location'ga mos kelishi kerak (masalan "/_video"). Bo'sh bo'lsa (lokal) backendning o'zi beradi.
   */
  get accelPrefix(): string | undefined {
    const p = (this.config.get<string>('VIDEO_ACCEL_PREFIX') ?? '').trim();
    return /^\/[A-Za-z0-9_-]+$/.test(p) ? p : undefined;
  }

  get ffmpeg(): string {
    return this.config.get<string>('FFMPEG_PATH') || 'ffmpeg';
  }

  get ffprobe(): string {
    return this.config.get<string>('FFPROBE_PATH') || 'ffprobe';
  }

  private int(key: string, fallback: number): number {
    const n = Number.parseInt(this.config.get<string>(key) ?? '', 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }
}

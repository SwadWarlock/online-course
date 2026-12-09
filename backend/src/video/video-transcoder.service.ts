import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildMasterPlaylist, KEY_PLACEHOLDER, type RenditionInfo } from './hls-playlist.js';
import { VideoStorage } from './video-storage.service.js';
import { VideoConfig } from './video.config.js';

export interface ProbeResult {
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface TranscodeResult {
  renditions: RenditionInfo[];
}

/** sifat balandligi → [maksimal video bitreyti, bufer] (kbit/s) */
const BITRATE: Record<number, number> = { 240: 400, 360: 800, 480: 1200, 720: 2500, 1080: 5000, 1440: 9000, 2160: 16000 };
const bitrateFor = (h: number) => BITRATE[h] ?? Math.round(h * 3.5);

const JOB_TIMEOUT_MS = 60 * 60_000;

@Injectable()
export class VideoTranscoder {
  private readonly logger = new Logger(VideoTranscoder.name);

  constructor(
    private readonly config: VideoConfig,
    private readonly storage: VideoStorage,
  ) {}

  /** Faylni ffprobe bilan tekshiradi. Haqiqiy video bo'lmasa xato tashlaydi (yuborilgan Content-Type'ga ishonmaymiz). */
  async probe(path: string): Promise<ProbeResult> {
    const { stdout } = await this.run(
      this.config.ffprobe,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path],
      30_000,
    );
    let json: {
      streams?: { codec_type?: string; width?: number; height?: number }[];
      format?: { duration?: string };
    };
    try {
      json = JSON.parse(stdout);
    } catch {
      throw new Error('Fayl video emas');
    }
    const video = json.streams?.find((s) => s.codec_type === 'video' && s.width && s.height);
    const duration = Number.parseFloat(json.format?.duration ?? '');
    if (!video || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('Fayl video emas yoki buzilgan');
    }
    return {
      durationSec: Math.max(1, Math.round(duration)),
      width: video.width!,
      height: video.height!,
      hasAudio: !!json.streams?.some((s) => s.codec_type === 'audio'),
    };
  }

  /**
   * Asl faylni AES-128 bilan shifrlangan HLS ga o'tkazadi (har sifat alohida ffmpeg ishga tushishi).
   * Kalit `secret/` da, pleylist va segmentlar `hls/` da qoladi.
   */
  async transcode(assetId: string, sourcePath: string, info: ProbeResult): Promise<TranscodeResult> {
    await this.storage.prepareAsset(assetId);
    const hls = this.storage.hlsDir(assetId);
    const secret = this.storage.secretDir(assetId);

    // Kalit va keyinfo: ichki kalit manzili xizmat berish paytida imzolangan manzilga almashtiriladi
    const keyPath = join(secret, 'key.bin');
    await writeFile(keyPath, randomBytes(16));
    const keyInfo = join(secret, 'keyinfo');
    await writeFile(keyInfo, `${KEY_PLACEHOLDER}\n${keyPath.replaceAll('\\', '/')}\n`);

    // Asl balandlikdan oshmaydigan sifatlar; hech biri sig'masa asl balandlik (juft songa)
    let heights = this.config.renditions.filter((h) => h <= info.height);
    if (heights.length === 0) heights = [info.height - (info.height % 2)];

    const result: RenditionInfo[] = [];
    for (const h of heights) {
      const name = `${h}p`;
      const kbps = bitrateFor(h);
      const args = [
        '-y',
        '-threads', String(this.config.ffmpegThreads),
        '-i', sourcePath,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-vf', `scale=-2:${h}`,
        '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-crf', '23',
        '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`,
        '-g', '48', '-keyint_min', '48', '-sc_threshold', '0',
        '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
        '-hls_time', '6',
        '-hls_playlist_type', 'vod',
        '-hls_flags', 'independent_segments',
        '-hls_key_info_file', keyInfo.replaceAll('\\', '/'),
        '-hls_segment_filename', `${name}_%05d.ts`,
        `${name}.m3u8`,
      ];
      await this.run(this.config.ffmpeg, args, JOB_TIMEOUT_MS, hls);

      const files = (await readdir(hls)).filter((f) => f.startsWith(`${name}_`) && f.endsWith('.ts'));
      if (files.length === 0) throw new Error(`${name}: segmentlar yaratilmadi`);
      let bytes = 0;
      for (const f of files) bytes += (await stat(join(hls, f))).size;

      const width = Math.round((info.width / info.height) * h);
      result.push({
        height: h,
        width: width - (width % 2),
        bandwidth: (bytes * 8) / info.durationSec,
      });
    }

    await writeFile(join(hls, 'master.m3u8'), buildMasterPlaylist(result));
    return { renditions: result };
  }

  private run(cmd: string, args: string[], timeoutMs: number, cwd?: string) {
    return new Promise<{ stdout: string }>((resolve, reject) => {
      // Argumentlar massiv sifatida beriladi (shell yo'q), shuning uchun buyruq inyeksiyasi mumkin emas
      const child = spawn(cmd, args, { cwd, windowsHide: true });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
      child.stderr.on('data', (d: Buffer) => (stderr = (stderr + d.toString()).slice(-4000)));
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`${cmd}: vaqt tugadi`));
      }, timeoutMs);
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`${cmd} ishga tushmadi: ${err.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) return resolve({ stdout });
        this.logger.warn(`${cmd} xato (${code}): ${stderr.slice(-500)}`);
        reject(new Error(`${cmd} xato bilan tugadi (${code})`));
      });
    });
  }
}

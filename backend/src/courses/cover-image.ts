import { createHash } from 'node:crypto';
import { detectReceiptImage, type ReceiptImage } from '../wallet/receipt-image.js';

/** Fayl nomi: mazmun xeshi + kengaytma (yo'l bosib o'tishdan himoya + o'zgarmas kesh) */
export const COVER_FILE = /^[0-9a-f]{32}\.(jpg|png|webp)$/;

export const MAX_COVER_BYTES = 2 * 1024 * 1024;

export function coverUrl(file: string | null): string | null {
  return file && COVER_FILE.test(file) ? `/media/covers/${file}` : null;
}

export function coverFileName(body: Buffer): { name: string; image: ReceiptImage } | null {
  const image = detectReceiptImage(body);
  if (!image) return null;
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 32);
  return { name: `${hash}.${image.ext}`, image };
}

export interface ReceiptImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Chek rasmini FAYL MAZMUNIGA qarab aniqlaydi (yuborilgan Content-Type yoki fayl nomiga ishonilmaydi).
 * Faqat JPEG, PNG va WebP; boshqa hamma narsa (HTML, SVG, PDF, bajariladigan fayllar) null.
 */
export function detectReceiptImage(buf: Buffer): ReceiptImage | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

/** Bazadagi fayl nomi faqat `<uuid>.<jpg|png|webp>` bo'lishi mumkin (yo'l bosib o'tishdan himoya) */
export const RECEIPT_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

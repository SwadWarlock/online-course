/** Dars fayli: ruxsat etilgan turlar FAYL MAZMUNIGA (birinchi baytlar) qarab aniqlanadi. */
export const MAX_LESSON_FILE_BYTES = 50 * 1024 * 1024;

type Kind = 'pdf' | 'zip' | 'png' | 'jpg';

const RULES: { exts: string[]; kind: Kind }[] = [
  { exts: ['pdf'], kind: 'pdf' },
  { exts: ['zip', 'docx', 'xlsx', 'pptx'], kind: 'zip' }, // Office fayllari ham ZIP konteyner
  { exts: ['png'], kind: 'png' },
  { exts: ['jpg', 'jpeg'], kind: 'jpg' },
];

export function kindOf(head: Buffer): Kind | null {
  if (head.length >= 5 && head.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && (head[2] === 0x03 || head[2] === 0x05) && (head[3] === 0x04 || head[3] === 0x06)) return 'zip';
  if (head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  return null;
}

/**
 * Fayl nomi va mazmuni mos bo'lsa tozalangan nomni qaytaradi, aks holda null
 * (masalan "hisobot.pdf" nomli, ichida ZIP/HTML/bajariladigan fayl bo'lsa rad etiladi).
 */
export function checkLessonFile(rawName: string, head: Buffer): { name: string } | null {
  const name = sanitizeFileName(rawName);
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const rule = RULES.find((r) => r.exts.includes(ext));
  const kind = kindOf(head);
  if (!rule || !kind || rule.kind !== kind) return null;
  return { name };
}

/** Yo'l ajratgichlari, boshqaruv belgilari va g'alati belgilar olib tashlanadi; uzunlik ≤ 100 */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>:*?|;%]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  const dot = cleaned.lastIndexOf('.');
  const ext = dot > 0 ? cleaned.slice(dot) : '';
  const stem = dot > 0 ? cleaned.slice(0, dot) : cleaned;
  return `${stem.slice(0, 100 - ext.length)}${ext}` || 'fayl';
}

/** Saqlangan nom faqat `<uuid>.bin` bo'lishi mumkin (yo'l bosib o'tishdan himoya) */
export const LESSON_FILE_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.bin$/;

/** Content-Disposition: ASCII zaxira nomi + UTF-8 asosiy nomi (RFC 5987) */
export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

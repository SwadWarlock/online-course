import { t } from "./uz";

/** 150000 → "150 000 soʻm" */
export function formatSom(amount: number): string {
  // Intl ajratgichi muhitga qarab oʻzgaradi (NBSP/narrow NBSP), shuning uchun qoʻlda
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ${t.common.somCurrency}`;
}

/** 725 → "12 daq" (soniyalar daqiqaga yaxlitlanadi, kamida 1) */
export function formatMinutes(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} ${t.common.min}`;
}

/** 1536000 → "1,5 MB" (fayl hajmi) */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/**
 * Kirishdan keyin qaytish manzili faqat shu saytning ichki yoʻli boʻlishi kerak.
 * "//evil.com", "/\evil.com" yoki "https://..." kabilar bosh sahifaga almashtiriladi (open redirect himoyasi).
 */
export function safeNext(next: string | null | undefined, fallback = "/kabinet"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}

/** "90 123-45-67", "+998 90 123 45 67" kabi kiritishni +998XXXXXXXXX ga keltiradi; yaroqsiz boʻlsa null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("998") ? digits.slice(3) : digits.length === 9 ? digits : null;
  if (!national || !/^[1-9]\d{8}$/.test(national)) return null;
  return `+998${national}`;
}

/** "Dasturlash asoslari" → "dasturlash-asoslari" (yoʻnalish slugi uchun taklif; faqat lotin) */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[ʻʼ'’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

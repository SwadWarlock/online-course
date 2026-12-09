/**
 * O'zbekiston raqamini +998XXXXXXXXX ko'rinishiga keltiradi.
 * Qabul qiladi: "+998 90 123 45 67", "998901234567", "90-123-45-67", "901234567".
 * Noto'g'ri bo'lsa null qaytaradi.
 */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let national: string;
  if (digits.length === 12 && digits.startsWith('998')) {
    national = digits.slice(3);
  } else if (digits.length === 9) {
    national = digits;
  } else {
    return null;
  }
  // Mobil/aloqa operator kodi 2 raqam, abonent raqami 7 raqam; birinchi raqam 0 bo'lmaydi
  if (!/^[1-9]\d{8}$/.test(national)) return null;
  return `+998${national}`;
}

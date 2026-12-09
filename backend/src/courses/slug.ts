import { randomBytes } from 'node:crypto';

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

/**
 * Sarlavhadan URL uchun slug yasaydi (o'zbek lotin/kirill, rus).
 * Noyoblik uchun oxiriga tasodifiy qo'shimcha qo'shiladi: "python-asoslari-a3f9c1".
 */
export function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[ʻʼ'’‘`]/g, '') // o' g' → o g
    .split('')
    .map((ch) => CYRILLIC[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  return `${base || 'kurs'}-${randomBytes(3).toString('hex')}`;
}

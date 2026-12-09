import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { M } from './messages.js';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === 'generated') return [];
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });
}

describe('xabar matnlari bitta joyda (src/common/messages.ts)', () => {
  it('HTTP istisnolariga oddiy matn to‘g‘ridan-to‘g‘ri yozilmagan', () => {
    const offenders = walk('src').filter((f) => /Exception\(\s*'[^']*'\s*\)/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('xabarlar o‘zbekcha, bo‘sh emas va takrorlanmaydi', () => {
    const values = Object.values(M);
    expect(values.every((v) => v.trim().length > 3)).toBe(true);
    expect(new Set(values).size).toBe(values.length);
  });
});

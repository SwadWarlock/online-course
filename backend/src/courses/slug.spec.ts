import { makeSlug } from './slug.js';

describe('makeSlug', () => {
  it('lotin sarlavha', () => {
    expect(makeSlug('Python asoslari')).toMatch(/^python-asoslari-[0-9a-f]{6}$/);
  });
  it('o‘ va g‘ belgilari', () => {
    expect(makeSlug("O'zbek tili: g'oya")).toMatch(/^ozbek-tili-goya-[0-9a-f]{6}$/);
  });
  it('kirill (rus)', () => {
    expect(makeSlug('Основы Python')).toMatch(/^osnovi-python-[0-9a-f]{6}$/);
  });
  it('faqat belgilardan iborat sarlavha', () => {
    expect(makeSlug('!!!')).toMatch(/^kurs-[0-9a-f]{6}$/);
  });
  it('uzun sarlavha qisqartiriladi', () => {
    expect(makeSlug('a'.repeat(200)).length).toBeLessThanOrEqual(57);
  });
  it('har safar har xil', () => {
    expect(makeSlug('Kurs')).not.toBe(makeSlug('Kurs'));
  });
});

import { checkLessonFile, contentDisposition, kindOf, LESSON_FILE_KEY, sanitizeFileName } from './lesson-file.js';

const pdf = Buffer.from('%PDF-1.7\n...');
const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

describe('lesson-file', () => {
  it('turi mazmunga qarab aniqlanadi', () => {
    expect([pdf, zip, png, jpg].map(kindOf)).toEqual(['pdf', 'zip', 'png', 'jpg']);
    expect(kindOf(Buffer.from('<html><script>'))).toBeNull();
    expect(kindOf(Buffer.from('MZ\x90\x00'))).toBeNull(); // .exe
    expect(kindOf(Buffer.alloc(0))).toBeNull();
  });

  it('nom kengaytmasi mazmunga mos bo‘lishi shart', () => {
    expect(checkLessonFile('Konspekt.pdf', pdf)).toEqual({ name: 'Konspekt.pdf' });
    expect(checkLessonFile('Jadval.XLSX', zip)).toEqual({ name: 'Jadval.XLSX' });
    expect(checkLessonFile('rasm.jpeg', jpg)).not.toBeNull();
    expect(checkLessonFile('rasm.png', png)).not.toBeNull();
    expect(checkLessonFile('hisobot.pdf', zip)).toBeNull(); // ZIP, PDF nomi bilan
    expect(checkLessonFile('virus.exe', Buffer.from('MZ'))).toBeNull();
    expect(checkLessonFile('sahifa.html', Buffer.from('<html>'))).toBeNull();
    expect(checkLessonFile('shartnoma.pdf', Buffer.from('<html>'))).toBeNull();
    expect(checkLessonFile('nokengaytma', pdf)).toBeNull();
  });

  it('nom tozalanadi: yo‘l, boshqaruv belgilari, nuqta bilan boshlanish, uzunlik', () => {
    expect(sanitizeFileName('../../etc/passwd.pdf')).toBe('passwd.pdf');
    expect(sanitizeFileName('C:\\Users\\a\\hujjat.pdf')).toBe('hujjat.pdf');
    expect(sanitizeFileName('a"b<c>.pdf')).toBe('abc.pdf');
    expect(sanitizeFileName('.htaccess.pdf')).toBe('htaccess.pdf');
    expect(sanitizeFileName('x\r\ny.pdf')).toBe('xy.pdf');
    expect(sanitizeFileName(`${'a'.repeat(200)}.pdf`)).toHaveLength(100);
    expect(sanitizeFileName(`${'a'.repeat(200)}.pdf`).endsWith('.pdf')).toBe(true);
    expect(sanitizeFileName('Oʻzbek tili darsi.pdf')).toBe('Oʻzbek tili darsi.pdf');
  });

  it('saqlangan kalit va Content-Disposition xavfsiz', () => {
    expect(LESSON_FILE_KEY.test('0b5e3d7a-88cb-40be-bff9-67950b8be2f2.bin')).toBe(true);
    expect(LESSON_FILE_KEY.test('../x.bin')).toBe(false);
    expect(LESSON_FILE_KEY.test('0b5e3d7a-88cb-40be-bff9-67950b8be2f2.exe')).toBe(false);
    const h = contentDisposition('Oʻzbek "darsi".pdf');
    expect(h).toContain('attachment;');
    expect(h).not.toMatch(/[\r\n]/);
    expect(h).toContain("filename*=UTF-8''");
    expect(h.split('filename="')[1]!.split('"')[0]).not.toContain('ʻ');
  });
});

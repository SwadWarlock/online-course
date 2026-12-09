import { detectReceiptImage, RECEIPT_FILE } from './receipt-image.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(4)]);

describe('detectReceiptImage', () => {
  it('JPEG, PNG va WebP ni tanib oladi', () => {
    expect(detectReceiptImage(jpeg)).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(detectReceiptImage(png)).toEqual({ mime: 'image/png', ext: 'png' });
    expect(detectReceiptImage(webp)).toEqual({ mime: 'image/webp', ext: 'webp' });
  });

  it.each([
    ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')],
    ['PDF', Buffer.from('%PDF-1.7 ...')],
    ['GIF', Buffer.from('GIF89a....')],
    ['exe', Buffer.from('MZ\u0090\u0000')],
    ['matn', Buffer.from('bu rasm emas')],
    ['bo‘sh', Buffer.alloc(0)],
    ['RIFF, lekin WebP emas (WAV)', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')])],
    ['qisqa JPEG', Buffer.from([0xff, 0xd8])],
  ])('%s rad etiladi', (_name, buf) => {
    expect(detectReceiptImage(buf)).toBeNull();
  });
});

describe('RECEIPT_FILE', () => {
  it('faqat uuid.kengaytma', () => {
    expect(RECEIPT_FILE.test('847d3a7e-88cb-40be-bff9-67950b8be2f2.jpg')).toBe(true);
    for (const bad of ['../x.jpg', 'a.jpg', '847d3a7e-88cb-40be-bff9-67950b8be2f2.svg', '847d3a7e-88cb-40be-bff9-67950b8be2f2.jpg/../x', '/etc/passwd']) {
      expect(RECEIPT_FILE.test(bad)).toBe(false);
    }
  });
});

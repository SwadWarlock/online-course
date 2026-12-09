import { buildMasterPlaylist, isSafeHlsFile, KEY_PLACEHOLDER, rewritePlaylist } from './hls-playlist.js';
import { signVideoToken, verifyVideoToken } from './video-token.js';

const SECRET = 'x'.repeat(32);
const ASSET = '11111111-1111-4111-8111-111111111111';
const NOW = 1_800_000_000;

describe('video token', () => {
  const token = signVideoToken({ a: ASSET, u: 'user-1', e: NOW + 600 }, SECRET);

  it('to‘g‘ri token qabul qilinadi', () => {
    expect(verifyVideoToken(token, ASSET, SECRET, NOW)).toMatchObject({ a: ASSET, u: 'user-1' });
  });
  it('muddati o‘tgan token rad etiladi', () => {
    expect(verifyVideoToken(token, ASSET, SECRET, NOW + 600)).toBeNull();
  });
  it('boshqa video uchun token ishlamaydi', () => {
    expect(verifyVideoToken(token, '22222222-2222-4222-8222-222222222222', SECRET, NOW)).toBeNull();
  });
  it('boshqa kalit bilan imzolangan token rad etiladi', () => {
    expect(verifyVideoToken(token, ASSET, 'y'.repeat(32), NOW)).toBeNull();
  });
  it('o‘zgartirilgan token rad etiladi', () => {
    const [payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ a: ASSET, u: 'user-1', e: NOW + 999_999 })).toString('base64url');
    expect(verifyVideoToken(`${forged}.${sig}`, ASSET, SECRET, NOW)).toBeNull();
    expect(verifyVideoToken(`${payload}.`, ASSET, SECRET, NOW)).toBeNull();
  });
  it('bo‘sh va g‘alati qiymatlar rad etiladi', () => {
    for (const bad of [undefined, '', 'abc', 'a.b.c', 'a'.repeat(2000)]) {
      expect(verifyVideoToken(bad, ASSET, SECRET, NOW)).toBeNull();
    }
  });
});

describe('isSafeHlsFile', () => {
  it.each(['master.m3u8', '720p.m3u8', '720p_00001.ts'])('%s ruxsat', (n) => {
    expect(isSafeHlsFile(n)).toBe(true);
  });
  it.each(['../key.bin', '..%2Fkey.bin', 'key.bin', 'keyinfo', 'a/b.ts', '.env', 'a.ts.exe', '', 'x'.repeat(80) + '.ts', '..\\a.ts'])(
    '%s taqiqlanadi',
    (n) => {
      expect(isSafeHlsFile(n)).toBe(false);
    },
  );
});

describe('rewritePlaylist', () => {
  const playlist = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    `#EXT-X-KEY:METHOD=AES-128,URI="${KEY_PLACEHOLDER}"`,
    '#EXTINF:6.000000,',
    '720p_00000.ts',
    '#EXT-X-ENDLIST',
    '',
  ].join('\n');

  it('segmentlarga token qo‘shadi va kalit manzilini almashtiradi', () => {
    const out = rewritePlaylist(playlist, { token: 'T0K', keyUrl: '/video/a/key?token=T0K' });
    expect(out).toContain('720p_00000.ts?token=T0K');
    expect(out).toContain('URI="/video/a/key?token=T0K"');
    expect(out).not.toContain(KEY_PLACEHOLDER);
    expect(out).toContain('#EXT-X-ENDLIST');
  });
});

describe('buildMasterPlaylist', () => {
  it('sifatlar o‘sish tartibida', () => {
    const m = buildMasterPlaylist([
      { height: 720, width: 1280, bandwidth: 2_500_000 },
      { height: 360, width: 640, bandwidth: 800_000 },
    ]);
    expect(m.indexOf('360p.m3u8')).toBeLessThan(m.indexOf('720p.m3u8'));
    expect(m).toContain('RESOLUTION=1280x720');
  });
});

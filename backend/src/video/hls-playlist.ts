/** ffmpeg yozadigan kalit manzili o'rniga qo'yiladigan belgi; xizmat berish paytida haqiqiy manzilga almashtiriladi. */
export const KEY_PLACEHOLDER = 'key://asset';

/**
 * Faqat HLS fayllari (.m3u8 va .ts) va oddiy nomlar. Yo'l ajratgichlar, nuqta-nuqta,
 * kalit va boshqa maxfiy fayllar bu qoidadan o'tmaydi.
 */
const SAFE_HLS_FILE = /^[A-Za-z0-9_-]{1,64}\.(m3u8|ts)$/;

export function isSafeHlsFile(name: string): boolean {
  return SAFE_HLS_FILE.test(name);
}

/**
 * Pleylistni foydalanuvchiga berishdan oldin: har bir segment/pleylist havolasiga token qo'shadi
 * va kalit manzilini imzolangan manzilga almashtiradi. Diskdagi fayl o'zgarmaydi.
 */
export function rewritePlaylist(text: string, opts: { token: string; keyUrl: string }): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (line.startsWith('#EXT-X-KEY')) {
        return line.replace(`URI="${KEY_PLACEHOLDER}"`, `URI="${opts.keyUrl}"`);
      }
      if (line === '' || line.startsWith('#')) return line;
      return `${line}?token=${opts.token}`;
    })
    .join('\n');
}

export interface RenditionInfo {
  height: number;
  width: number;
  /** bit/soniya */
  bandwidth: number;
}

/** Asosiy (master) pleylist: pleyer tarmoq tezligiga qarab sifatni o'zi tanlaydi. */
export function buildMasterPlaylist(renditions: RenditionInfo[]): string {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const r of [...renditions].sort((a, b) => a.height - b.height)) {
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${Math.max(1, Math.round(r.bandwidth))},RESOLUTION=${r.width}x${r.height}`,
      `${r.height}p.m3u8`,
    );
  }
  return lines.join('\n') + '\n';
}

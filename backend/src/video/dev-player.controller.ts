import { Controller, Get, Header, NotFoundException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';

const PAGE = `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Video pleyer (sinov)</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px}
input,button{font:inherit;padding:8px;margin:4px 0;width:100%;box-sizing:border-box}
button{cursor:pointer}video{width:100%;background:#000;margin-top:12px;border-radius:8px}
pre{background:#f4f4f6;padding:10px;border-radius:6px;white-space:pre-wrap;word-break:break-all}
</style></head><body>
<h1>Video pleyer (faqat sinov uchun)</h1>
<p>Kirish tokenini (<code>accessToken</code>) va dars ID sini kiriting. Sahifa production'da ishlamaydi.</p>
<input id="tok" placeholder="accessToken" autocomplete="off">
<input id="lesson" placeholder="lessonId (dars ID)" autocomplete="off">
<button id="go">Ijro etish</button>
<pre id="log"></pre>
<video id="v" controls playsinline></video>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js"></script>
<script>
const log = (t) => (document.getElementById('log').textContent = t);
document.getElementById('go').onclick = async () => {
  try {
    log('Havola olinmoqda...');
    const r = await fetch('/learn/lessons/' + document.getElementById('lesson').value.trim() + '/video', {
      headers: { Authorization: 'Bearer ' + document.getElementById('tok').value.trim() },
    });
    const j = await r.json();
    if (!r.ok) return log('Xato ' + r.status + ': ' + (j.message || JSON.stringify(j)));
    log('Havola amal qiladi: ' + j.expiresAt + '\\nDavomiyligi: ' + j.durationSec + ' s');
    const v = document.getElementById('v');
    if (window.Hls && Hls.isSupported()) {
      const hls = new Hls();
      hls.on(Hls.Events.ERROR, (_, d) => d.fatal && log('Pleyer xatosi: ' + d.type + ' / ' + d.details));
      hls.loadSource(j.playlistUrl);
      hls.attachMedia(v);
    } else {
      v.src = j.playlistUrl; // Safari: HLS ni o'zi ijro etadi
    }
    v.play().catch(() => {});
  } catch (e) { log(String(e)); }
};
</script></body></html>`;

/** Qo'lda sinash uchun. Production'da mavjud emas. */
@Public()
@Controller('dev')
export class DevPlayerController {
  @Get('player')
  @Header('Content-Type', 'text/html; charset=utf-8')
  player() {
    if (process.env.NODE_ENV === 'production') throw new NotFoundException();
    return PAGE;
  }
}

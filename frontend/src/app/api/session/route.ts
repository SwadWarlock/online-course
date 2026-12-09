import { cookies } from "next/headers";

/**
 * Bo'sh javob. Bu marshrut proxy.ts dan o'tadi, shuning uchun u chaqirilganda tugagan access token
 * yangilanadi. Uzoq davom etadigan so'rovlardan (video yuklash) oldin brauzer shuni chaqiradi.
 * `cookies()` o'qish marshrutni so'rov paytida ishlaydigan qiladi (build vaqtida oldindan tayyorlanmaydi).
 */
export async function GET() {
  await cookies();
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}

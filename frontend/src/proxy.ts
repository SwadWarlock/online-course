import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REF_COOKIE, REF_PATTERN, REFRESH_COOKIE, accessCookieOptions, refCookieOptions, refreshCookieOptions } from "@/lib/auth-cookies";
import type { TokenPair } from "@/lib/types";

const API_URL = process.env.API_URL ?? "http://localhost:3000";

type Refreshed = TokenPair | "invalid" | "unavailable";

/*
 * Access token cookie'si tugagan, lekin refresh token bor boʻlsa, sahifa chizilishidan OLDIN yangilaymiz.
 *
 * Backend refresh tokenni bir marta ishlatishga ruxsat beradi: qayta ishlatilgan token oʻgʻirlik deb
 * hisoblanadi va butun sessiya yopiladi. Brauzer bir vaqtda bir nechta soʻrov (sahifa, prefetch) yuborsa,
 * hammasi bir xil eski tokenni olib keladi. Shuning uchun bir xil token uchun yangilash BIR marta
 * bajariladi va natija qisqa muddat boshqa soʻrovlarga ham beriladi.
 * (Bitta server jarayoni uchun; bir nechta nusxa boʻlsa umumiy ombor kerak.)
 */
const inflight = new Map<string, { at: number; result: Promise<Refreshed> }>();
const SHARE_MS = 30_000;

async function refresh(refreshToken: string): Promise<Refreshed> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return (await res.json()) as TokenPair;
    return res.status === 401 ? "invalid" : "unavailable";
  } catch {
    return "unavailable";
  }
}

function refreshOnce(refreshToken: string): Promise<Refreshed> {
  const now = Date.now();
  for (const [key, entry] of inflight) if (now - entry.at > SHARE_MS) inflight.delete(key);

  const existing = inflight.get(refreshToken);
  if (existing) return existing.result;
  const result = refresh(refreshToken);
  inflight.set(refreshToken, { at: now, result });
  // Vaqtinchalik xato keyingi urinishni bloklamasin
  void result.then((r) => r === "unavailable" && inflight.delete(refreshToken));
  return result;
}

export async function proxy(req: NextRequest) {
  const res = await handle(req);
  // ?ref=KOD: ustozning oʻz havolasi orqali kelgan tashrif (keyingi xarid shu ustozga bogʻlanadi)
  const ref = req.nextUrl.searchParams.get("ref");
  if (ref && REF_PATTERN.test(ref)) res.cookies.set(REF_COOKIE, ref, refCookieOptions());
  return res;
}

async function handle(req: NextRequest) {
  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (access || !refreshToken) return NextResponse.next();

  const result = await refreshOnce(refreshToken);
  if (result === "unavailable") return NextResponse.next();

  if (result === "invalid") {
    // Yaroqsiz refresh token: foydalanuvchi mehmon sifatida davom etadi
    const res = NextResponse.next();
    res.cookies.delete(REFRESH_COOKIE);
    return res;
  }

  // Yangi tokenlarni shu soʻrovning oʻzi uchun ham (server komponentlar) va brauzerga ham beramiz
  req.cookies.set(ACCESS_COOKIE, result.accessToken);
  req.cookies.set(REFRESH_COOKIE, result.refreshToken);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(ACCESS_COOKIE, result.accessToken, accessCookieOptions(result.expiresIn));
  res.cookies.set(REFRESH_COOKIE, result.refreshToken, refreshCookieOptions());
  return res;
}

export const config = {
  // Chetda: statik fayllar, video (token havolada), kirish/chiqish (oʻzi cookie qoʻyadi) va video yuklash
  // (proxy katta tanani buferlab, qirqib qoʻyishi mumkin)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|video/|media/|api/auth/|api/upload/).*)"],
};

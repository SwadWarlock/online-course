/** Token cookie nomlari va sozlamalari (server va proxy uchun umumiy). httpOnly: JavaScript ularni oʻqiy olmaydi. */
export const ACCESS_COOKIE = "kh_at";
export const REFRESH_COOKIE = "kh_rt";

const REFRESH_MAX_AGE = 30 * 24 * 60 * 60; // backend muddati tugagan tokenni baribir rad etadi

function base() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

/** expiresIn: backend soniyada (yoki millisekundda) beradi; cookie tokendan biroz oldin tugaydi. */
export function accessCookieOptions(expiresIn: number) {
  const seconds = expiresIn > 100_000 ? Math.floor(expiresIn / 1000) : expiresIn;
  return { ...base(), maxAge: Math.max(30, seconds - 30) };
}

export function refreshCookieOptions() {
  return { ...base(), maxAge: REFRESH_MAX_AGE };
}

/** Ustozning oʻz havolasi (?ref=KOD): 30 kun saqlanadi, xarid paytida server oʻqiydi. */
export const REF_COOKIE = "kh_ref";
export const REF_PATTERN = /^[A-Za-z0-9]{4,20}$/;

export function refCookieOptions() {
  return { ...base(), maxAge: REFRESH_MAX_AGE };
}

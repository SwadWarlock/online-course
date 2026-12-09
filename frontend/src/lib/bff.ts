import "server-only";
import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "./auth-cookies";

/**
 * Brauzerdan keladigan oʻzgartiruvchi soʻrovlar faqat shu saytning oʻzidan boʻlishi kerak (CSRF himoyasi).
 * Origin sarlavhasi yoʻq yoki boshqa host boʻlsa rad etiladi.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jsonError(message: string, status: number) {
  return Response.json({ message }, { status });
}

/** Cookie'dagi access token (route handler ichida) */
export async function accessToken(): Promise<string | null> {
  return (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
}

/** Backend status kodini brauzerga mos kodga aylantiradi (ichki xatolar 503 boʻlib koʻrinadi). */
export function clientStatus(status: number): number {
  if (status === 0 || status >= 500) return 503;
  return status;
}

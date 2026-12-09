import "server-only";
import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "./bff";
import { t } from "./uz";

export const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Yuklash marshrutlari uchun umumiy tekshiruv: bir xil sayt, kirgan foydalanuvchi, to'g'ri identifikatorlar */
export async function uploadGuard(req: NextRequest, ids: Record<string, string>, mutating = true) {
  if (mutating && !isSameOrigin(req)) return { error: jsonError(t.errors.forbidden, 403) };
  const token = await accessToken();
  if (!token) return { error: jsonError(t.errors.loginFirst, 401) };
  for (const v of Object.values(ids)) if (!UUID.test(v)) return { error: jsonError(t.errors.notogriIdentifikator, 400) };
  return { token };
}

/** Backend javobini mijozga qaytaradi (5xx tafsilotsiz) */
export async function relay(res: Response) {
  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

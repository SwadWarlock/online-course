import type { NextRequest } from "next/server";
import { accessToken, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dars faylini yuklab olish: backend yozilganlikni tekshiradi, javob oqim bilan uzatiladi.
 * Fayl hech qachon brauzerda ochilmaydi (attachment + nosniff + sandbox) — faqat yuklab olinadi.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/lesson-file/[lessonId]">) {
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);
  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/learn/lessons/${lessonId}/file`, { headers: { authorization: `Bearer ${token}` } });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
  if (!res.ok || !res.body) {
    if (res.status >= 500) return jsonError(t.errors.serverError, 503);
    const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message;
    return jsonError(typeof m === "string" ? m : "Fayl topilmadi", res.status === 403 ? 403 : 404);
  }

  const headers = new Headers();
  headers.set("content-type", "application/octet-stream");
  headers.set("content-disposition", res.headers.get("content-disposition") ?? "attachment");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-security-policy", "default-src 'none'; sandbox");
  headers.set("cache-control", "private, no-store");
  const length = res.headers.get("content-length");
  if (length) headers.set("content-length", length);
  return new Response(res.body, { status: 200, headers });
}

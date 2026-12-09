import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dars faylini yuklash: tana backendga oqim sifatida uzatiladi (≤ 50 MB). Fayl turini (nom va mazmun mosligi)
 * va hajmni backend tekshiradi. Bu marshrut proxy.ts dan chetda; brauzer yuklashdan oldin `/api/session` ni chaqiradi.
 */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/upload/lesson-file/[lessonId]">) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);
  const name = (req.nextUrl.searchParams.get("name") ?? "").slice(0, 200);
  if (!name.trim()) return jsonError(t.errors.faylNomiYoq, 400);
  if (!req.body) return jsonError(t.errors.noFile, 400);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/lessons/${lessonId}/file?name=${encodeURIComponent(name)}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
      body: req.body,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }

  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

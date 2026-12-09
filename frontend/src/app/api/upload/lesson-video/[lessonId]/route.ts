import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Video yuklash: so'rov tanasi hech qayerda yig'ilmasdan backendga oqim sifatida uzatiladi.
 * Hajm va fayl turi chegarasini backend tekshiradi (ffprobe, VIDEO_MAX_UPLOAD_MB).
 * Bu marshrut proxy.ts dan chetda (katta tanani buferlamasligi uchun); token yangilash
 * kerak bo'lsa, brauzer yuklashdan oldin `/api/session` ni chaqiradi.
 */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/upload/lesson-video/[lessonId]">) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);
  if (!req.body) return jsonError(t.errors.noFile, 400);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/lessons/${lessonId}/video`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
      body: req.body,
      // Oqim yuborish uchun Node fetch `duplex` ni talab qiladi
      duplex: "half",
    } as RequestInit & { duplex: "half" });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }

  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

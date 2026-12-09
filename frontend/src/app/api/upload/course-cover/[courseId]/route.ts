import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "@/lib/bff";
import { CATALOG_TAG } from "@/lib/cache-tags";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Kurs muqovasini yuklash: rasm backendga oqim sifatida uzatiladi; tur (JPEG/PNG/WebP) va hajmni (≤ 2 MB)
 * backend fayl mazmuniga qarab tekshiradi. Bu marshrut proxy.ts dan chetda (tana buferlanmasligi uchun).
 */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/upload/course-cover/[courseId]">) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { courseId } = await ctx.params;
  if (!UUID.test(courseId)) return jsonError(t.errors.courseUnknown, 400);
  if (!req.body) return jsonError(t.errors.rasmYoq, 400);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/courses/${courseId}/cover`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
      body: req.body,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }

  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  if (res.ok) revalidateTag(CATALOG_TAG, { expire: 0 }); // katalogda yangi muqova darrov koʻrinsin
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

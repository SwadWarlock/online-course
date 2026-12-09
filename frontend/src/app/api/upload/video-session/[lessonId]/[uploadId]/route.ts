import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/bff";
import { API_URL, relay, uploadGuard } from "@/lib/upload-bff";
import { t } from "@/lib/uz";

type Ctx = RouteContext<"/api/upload/video-session/[lessonId]/[uploadId]">;

/** Holat: nechta bayt qabul qilingan (uzilgandan keyin davom etish uchun) */
export async function GET(req: NextRequest, ctx: Ctx) {
  const { lessonId, uploadId } = await ctx.params;
  const g = await uploadGuard(req, { lessonId, uploadId }, false);
  if ("error" in g) return g.error;
  try {
    return relay(await fetch(`${API_URL}/lessons/${lessonId}/video/uploads/${uploadId}`, { headers: { authorization: `Bearer ${g.token}` } }));
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
}

/** Bitta bo'lak: tana backendga oqim bilan uzatiladi; `?offset=` serverdagi qabul qilingan baytga teng bo'lishi shart */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const { lessonId, uploadId } = await ctx.params;
  const g = await uploadGuard(req, { lessonId, uploadId });
  if ("error" in g) return g.error;
  const offset = Number(req.nextUrl.searchParams.get("offset"));
  if (!Number.isInteger(offset) || offset < 0) return jsonError(t.errors.joyNotogri, 400);
  if (!req.body) return jsonError(t.errors.bolakYoq, 400);
  try {
    return relay(
      await fetch(`${API_URL}/lessons/${lessonId}/video/uploads/${uploadId}?offset=${offset}`, {
        method: "PUT",
        headers: { authorization: `Bearer ${g.token}`, "content-type": "application/octet-stream" },
        body: req.body,
        duplex: "half",
      } as RequestInit & { duplex: "half" }),
    );
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { lessonId, uploadId } = await ctx.params;
  const g = await uploadGuard(req, { lessonId, uploadId });
  if ("error" in g) return g.error;
  try {
    return relay(await fetch(`${API_URL}/lessons/${lessonId}/video/uploads/${uploadId}`, { method: "DELETE", headers: { authorization: `Bearer ${g.token}` } }));
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
}

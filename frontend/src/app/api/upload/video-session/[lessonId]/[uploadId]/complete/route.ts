import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/bff";
import { API_URL, relay, uploadGuard } from "@/lib/upload-bff";
import { t } from "@/lib/uz";

/** Hamma bo'laklar yuborilgach yakunlash: backend video ekanini tekshiradi va o'tkazish navbatiga qo'yadi */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/upload/video-session/[lessonId]/[uploadId]/complete">) {
  const { lessonId, uploadId } = await ctx.params;
  const g = await uploadGuard(req, { lessonId, uploadId });
  if ("error" in g) return g.error;
  try {
    return relay(await fetch(`${API_URL}/lessons/${lessonId}/video/uploads/${uploadId}/complete`, { method: "POST", headers: { authorization: `Bearer ${g.token}`, "content-type": "application/json" }, body: "{}" }));
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
}

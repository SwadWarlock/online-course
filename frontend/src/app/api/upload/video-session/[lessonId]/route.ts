import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/bff";
import { API_URL, relay, uploadGuard } from "@/lib/upload-bff";
import { t } from "@/lib/uz";

/** Bo'laklab yuklash sessiyasini boshlash: `{size, fileName}` → `{uploadId, chunkSize, received}` */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/upload/video-session/[lessonId]">) {
  const { lessonId } = await ctx.params;
  const g = await uploadGuard(req, { lessonId });
  if ("error" in g) return g.error;
  const body = (await req.json().catch(() => null)) as { size?: unknown; fileName?: unknown } | null;
  if (typeof body?.size !== "number" || typeof body.fileName !== "string") return jsonError(t.errors.malumotToliqEmas, 400);
  try {
    return relay(await fetch(`${API_URL}/lessons/${lessonId}/video/uploads`, { method: "POST", headers: { authorization: `Bearer ${g.token}`, "content-type": "application/json" }, body: JSON.stringify({ size: body.size, fileName: body.fileName }) }));
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
}

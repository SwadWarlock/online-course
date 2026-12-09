import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Dars progressini saqlaydi (video davomida davriy chaqiriladi). */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/progress/[lessonId]">) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);

  const body = (await req.json().catch(() => null)) as { watchedSec?: unknown; completed?: unknown } | null;
  const watchedSec = typeof body?.watchedSec === "number" ? Math.floor(body.watchedSec) : NaN;
  if (!Number.isFinite(watchedSec) || watchedSec < 0 || watchedSec > 86_400) return jsonError(t.errors.qiymatNotogri, 400);

  const res = await api<unknown>(`/learn/lessons/${lessonId}/progress`, {
    method: "PUT",
    token,
    body: { watchedSec, ...(body?.completed === true ? { completed: true } : {}) },
  });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  return Response.json(res.data);
}

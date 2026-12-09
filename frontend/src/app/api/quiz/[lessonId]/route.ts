import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { clientIp } from "@/lib/client-ip";
import { t } from "@/lib/uz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Testni topshirish. Baholash va to'g'ri javoblar faqat backendda; bu yerda hech narsa hisoblanmaydi. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/quiz/[lessonId]">) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);
  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);

  const body = (await req.json().catch(() => null)) as { answers?: unknown } | null;
  if (!Array.isArray(body?.answers)) return jsonError(t.errors.javoblarYuborilmadi, 400);

  const res = await api(`/learn/lessons/${lessonId}/quiz/attempts`, { method: "POST", token, body: { answers: body.answers }, ip: clientIp(req) });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  return Response.json(res.data);
}

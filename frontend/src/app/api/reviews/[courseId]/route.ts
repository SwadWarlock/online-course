import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { CATALOG_TAG } from "@/lib/cache-tags";
import { clientIp } from "@/lib/client-ip";
import { t } from "@/lib/uz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guard(req: NextRequest, ctx: RouteContext<"/api/reviews/[courseId]">) {
  if (!isSameOrigin(req)) return { error: jsonError(t.errors.forbidden, 403) };
  const token = await accessToken();
  if (!token) return { error: jsonError(t.errors.loginFirst, 401) };
  const { courseId } = await ctx.params;
  if (!UUID.test(courseId)) return { error: jsonError(t.errors.courseUnknown, 400) };
  return { token, courseId };
}

/** Sharh yozish/yangilash. Baho va izoh qoidalarini backend tekshiradi. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/reviews/[courseId]">) {
  const g = await guard(req, ctx);
  if ("error" in g) return g.error;
  const body = (await req.json().catch(() => null)) as { rating?: unknown; comment?: unknown } | null;
  const res = await api(`/my/reviews/${g.courseId}`, {
    method: "PUT",
    token: g.token,
    body: { rating: body?.rating, comment: typeof body?.comment === "string" ? body.comment : null },
    ip: clientIp(req),
  });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  revalidateTag(CATALOG_TAG, { expire: 0 }); // reyting katalogda darrov yangilansin
  return Response.json(res.data);
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/reviews/[courseId]">) {
  const g = await guard(req, ctx);
  if ("error" in g) return g.error;
  const res = await api(`/my/reviews/${g.courseId}`, { method: "DELETE", token: g.token, ip: clientIp(req) });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  revalidateTag(CATALOG_TAG, { expire: 0 });
  return Response.json(res.data);
}

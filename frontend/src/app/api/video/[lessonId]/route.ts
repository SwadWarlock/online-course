import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Imzolangan pleylist havolasini beradi. Havola `/video/...` koʻrinishida: brauzer uni shu saytdan
 * soʻraydi, next.config rewrite uni backendga yoʻnaltiradi.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/video/[lessonId]">) {
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { lessonId } = await ctx.params;
  if (!UUID.test(lessonId)) return jsonError(t.errors.lessonUnknown, 400);

  const res = await api<{ playlistUrl: string; expiresAt: string; durationSec: number }>(
    `/learn/lessons/${lessonId}/video`,
    { token },
  );
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  return Response.json(res.data, { headers: { "Cache-Control": "private, no-store" } });
}

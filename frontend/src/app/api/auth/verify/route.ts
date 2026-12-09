import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { ACCESS_COOKIE, REFRESH_COOKIE, accessCookieOptions, refreshCookieOptions } from "@/lib/auth-cookies";
import { clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { clientIp } from "@/lib/client-ip";
import { normalizePhone } from "@/lib/format";
import type { TokenPair } from "@/lib/types";
import { t } from "@/lib/uz";

/** Kodni tekshiradi; muvaffaqiyatli boʻlsa tokenlarni httpOnly cookie'ga yozadi (brauzerga token berilmaydi). */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);

  const body = (await req.json().catch(() => null)) as { phone?: unknown; code?: unknown } | null;
  const phone = typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!phone || !/^\d{6}$/.test(code)) return jsonError(t.errors.kod6TaRaqamdan, 400);

  const res = await api<TokenPair>("/auth/telegram/verify", { method: "POST", body: { phone, code }, ip: clientIp(req) });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, res.data.accessToken, accessCookieOptions(res.data.expiresIn));
  response.cookies.set(REFRESH_COOKIE, res.data.refreshToken, refreshCookieOptions());
  return response;
}

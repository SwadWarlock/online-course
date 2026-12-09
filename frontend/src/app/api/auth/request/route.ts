import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { clientIp } from "@/lib/client-ip";
import { normalizePhone } from "@/lib/format";
import { t } from "@/lib/uz";

/** Telefon raqamini yuboradi; Telegram bot havolasini qaytaradi. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);

  const body = (await req.json().catch(() => null)) as { phone?: unknown } | null;
  const phone = typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
  if (!phone) return jsonError(t.errors.phoneInvalid, 400);

  const res = await api<{ botLink: string; expiresInSec: number }>("/auth/telegram/request", {
    method: "POST",
    body: { phone },
    ip: clientIp(req),
  });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));

  // Havola faqat Telegramga olib borishi kerak
  if (!res.data.botLink.startsWith("https://t.me/")) return jsonError(t.errors.notConfigured, 503);
  return Response.json({ phone, botLink: res.data.botLink });
}

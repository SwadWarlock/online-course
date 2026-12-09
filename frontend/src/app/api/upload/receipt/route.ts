import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "@/lib/bff";
import { clientIp } from "@/lib/client-ip";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";

/**
 * Chek rasmini yuborish: so'rov tanasi (rasm) backendga oqim sifatida uzatiladi, summa va izoh
 * query'da. Rasm turi va hajmini (≤ 5 MB) backend fayl mazmuniga qarab tekshiradi.
 * Bu marshrut proxy.ts dan chetda; brauzer yuborishdan oldin `/api/session` ni chaqiradi.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);
  if (!req.body) return jsonError(t.errors.rasmYuborilmadi, 400);

  const amount = Number(req.nextUrl.searchParams.get("amount"));
  if (!Number.isInteger(amount) || amount <= 0) return jsonError(t.errors.amountInvalid, 400);
  const note = (req.nextUrl.searchParams.get("note") ?? "").slice(0, 200);

  const qs = new URLSearchParams({ amount: String(amount) });
  if (note.trim()) qs.set("note", note.trim());

  let res: Response;
  try {
    res = await fetch(`${API_URL}/wallet/topups?${qs}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/octet-stream",
        ...(clientIp(req) ? { "x-forwarded-for": clientIp(req)! } : {}),
      },
      body: req.body,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }

  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

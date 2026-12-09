import type { NextRequest } from "next/server";
import { accessToken, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Chek rasmini ko'rsatadi (egasi yoki admin; huquqni backend tekshiradi).
 * Faqat rasm turlari uzatiladi va brauzerga "taxmin qilmasdan" ko'rsatish buyuriladi.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/receipt/[id]">) {
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const { id } = await ctx.params;
  if (!UUID.test(id)) return jsonError(t.errors.chekAniqlanmadi, 400);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/wallet/topups/${id}/receipt`, { headers: { authorization: `Bearer ${token}` } });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }
  if (!res.ok) return jsonError(t.errors.receiptNotFound, res.status >= 500 ? 503 : res.status === 401 ? 401 : 404);

  const type = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!IMAGE_TYPES.has(type)) return jsonError(t.errors.receiptNotFound, 404);

  return new Response(res.body, {
    status: 200,
    headers: {
      "content-type": type,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; sandbox",
      "cache-control": "private, no-store",
    },
  });
}

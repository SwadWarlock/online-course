import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { REF_COOKIE, REF_PATTERN } from "@/lib/auth-cookies";
import { clientIp } from "@/lib/client-ip";
import { t } from "@/lib/uz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface OrderResponse {
  id: string;
  status: string;
  checkout?: { url: string; method: "GET" | "POST" };
}

/**
 * Kursni sotib olish. Sinov rejimida (PAYMENT_PROVIDER=MOCK) toʻlov shu yerning oʻzida bajariladi;
 * haqiqiy provayderlarda foydalanuvchi toʻlov sahifasiga yoʻnaltiriladi.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);
  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  const body = (await req.json().catch(() => null)) as { courseId?: unknown } | null;
  const courseId = typeof body?.courseId === "string" && UUID.test(body.courseId) ? body.courseId : null;
  if (!courseId) return jsonError(t.errors.courseUnknown, 400);
  // Ustozning oʻz havolasi: cookie'dan (mijoz yuborgan qiymatga emas); backend baribir kurs ustoziga mosligini tekshiradi
  const cookieRef = req.cookies.get(REF_COOKIE)?.value;
  const ref = cookieRef && REF_PATTERN.test(cookieRef) ? cookieRef : undefined;

  const provider = process.env.PAYMENT_PROVIDER ?? "BALANCE";
  const created = await api<OrderResponse>("/orders", { method: "POST", token, body: { courseId, provider, ref }, ip: clientIp(req) });
  if (!created.ok) {
    if (created.status === 409) return Response.json({ status: "OWNED" }); // allaqachon sotib olingan
    if (created.status === 402) {
      // Hamyonda mablag' yetarli emas: yetmayotgan summa bilan hisobni to'ldirishga yo'naltiramiz
      const b = (created.body ?? {}) as { missing?: number; balance?: number; price?: number };
      return Response.json({ status: "INSUFFICIENT", message: created.message, missing: b.missing ?? null, balance: b.balance ?? null, price: b.price ?? null }, { status: 402 });
    }
    return jsonError(created.message, clientStatus(created.status));
  }

  // Hamyondan to'lov darhol bajariladi
  if (provider === "BALANCE") return Response.json({ status: "PAID", orderId: created.data.id });

  const checkout = created.data.checkout;
  if (provider === "MOCK" && checkout?.url.startsWith("/payments/mock/")) {
    const paid = await api<{ status: string }>(checkout.url, { method: "POST", token });
    if (!paid.ok) return jsonError(paid.message, clientStatus(paid.status));
    return Response.json({ status: "PAID", orderId: created.data.id });
  }

  // Haqiqiy toʻlov tizimlari: provayder sahifasiga yoʻnaltirish (keyingi bosqich)
  return Response.json({ status: "REDIRECT", url: checkout?.url ?? null, orderId: created.data.id });
}

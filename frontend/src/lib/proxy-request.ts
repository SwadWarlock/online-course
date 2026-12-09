import "server-only";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { accessToken, isSameOrigin, jsonError } from "./bff";
import { CATALOG_TAG } from "./cache-tags";
import { clientIp } from "./client-ip";
import { t } from "./uz";

const API_URL = process.env.API_URL ?? "http://localhost:3000";
const AFFECTS_CATALOG = /^\/(admin\/)?(courses|modules|lessons|categories|reviews)(\/|$)/;
const MAX_BODY = 200_000; // 200 KB: matn uchun yetarli, video bu yerdan oʻtmaydi

/**
 * Cheklangan BFF proksi uchun umumiy qism. `target`: ruxsat etilgan backend yoʻli
 * (marshrut roʻyxati tomonidan tasdiqlangan) yoki null (ruxsat yoʻq → 404).
 * Token cookie'dan olinadi va backendga `Authorization` sifatida qoʻshiladi.
 */
export async function proxyRequest(req: NextRequest, target: string | null): Promise<Response> {
  if (!target) return jsonError(t.errors.notFound, 404);

  const mutating = req.method !== "GET";
  if (mutating && !isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);

  const token = await accessToken();
  if (!token) return jsonError(t.errors.loginFirst, 401);

  let body: string | undefined;
  if (mutating && req.method !== "DELETE") {
    const text = await req.text();
    if (text.length > MAX_BODY) return jsonError(t.errors.sorovJudaKatta, 413);
    // Baʼzi amallarda (submit, approve) tana boʻlmaydi; boʻlsa, JSON boʻlishi shart
    if (text.trim() !== "") {
      try {
        JSON.parse(text);
      } catch {
        return jsonError(t.errors.sorovNotogri, 400);
      }
      body = text;
    }
  }

  const ip = clientIp(req);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${target}`, {
      method: req.method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(ip ? { "x-forwarded-for": ip } : {}),
      },
      body,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return jsonError(t.errors.noConnection, 503);
  }

  // Katalogga ta'sir qiladigan o'zgarish (kurs, modul, dars, yo'nalish): keshni darhol bekor qilamiz,
  // aks holda mijoz bir muddat eski narx/ID ni ko'rib turadi
  if (mutating && res.ok && AFFECTS_CATALOG.test(target)) revalidateTag(CATALOG_TAG, { expire: 0 });

  // Ichki xatolar tafsilotsiz; 4xx xabarlari (foydalanuvchiga moʻljallangan) oʻzgarishsiz
  if (res.status >= 500) return jsonError(t.errors.serverError, 503);
  if (res.status === 204) return new Response(null, { status: 204 });
  const text = await res.text();
  return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
}

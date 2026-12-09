import { revalidateTag } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { CATALOG_TAG } from "@/lib/cache-tags";

/**
 * Katalog keshini tashqaridan bekor qilish: backenddagi o'zgarishdan keyin (seed skripti, admin vositalari).
 * Maxfiy kalit `REVALIDATE_SECRET` sozlangan bo'lsagina ishlaydi va `x-revalidate-secret` sarlavhasi
 * bilan mos kelishi shart; aks holda marshrut mavjud emasdek (404).
 */
export async function POST(req: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || secret.length < 16) return new Response(null, { status: 404 });

  const given = Buffer.from(req.headers.get("x-revalidate-secret") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response(null, { status: 404 });

  revalidateTag(CATALOG_TAG, { expire: 0 });
  return Response.json({ ok: true });
}

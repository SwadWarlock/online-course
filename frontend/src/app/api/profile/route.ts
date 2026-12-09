import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { accessToken, clientStatus, isSameOrigin, jsonError } from "@/lib/bff";
import { clientIp } from "@/lib/client-ip";

/** Profil: foydalanuvchi oʻz ismini oʻzgartiradi. Qoidalarni (harflar, 2–60 belgi) backend tekshiradi. */
export async function PATCH(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError("Ruxsat yoʻq", 403);
  const token = await accessToken();
  if (!token) return jsonError("Avval tizimga kiring", 401);
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  if (typeof body?.name !== "string") return jsonError("Ism kiritilmadi", 400);

  const res = await api<{ name: string }>("/me", { method: "PATCH", token, body: { name: body.name }, ip: clientIp(req) });
  if (!res.ok) return jsonError(res.message, clientStatus(res.status));
  return Response.json(res.data);
}

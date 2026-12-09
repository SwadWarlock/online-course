import type { NextRequest } from "next/server";
import { resolveAdminRoute } from "@/lib/admin-routes";
import { proxyRequest } from "@/lib/proxy-request";

/**
 * Admin paneli uchun cheklangan proksi: faqat `admin-routes.ts` ro'yxatidagi amallar (POST).
 * Ro'yxatlarni sahifalarning o'zi serverda oladi, shuning uchun GET kerak emas.
 * Admin huquqini backend har so'rovda tekshiradi.
 */
async function handle(req: NextRequest, ctx: RouteContext<"/api/a/[...path]">) {
  const { path } = await ctx.params;
  return proxyRequest(req, resolveAdminRoute(req.method, path));
}

export const POST = handle;

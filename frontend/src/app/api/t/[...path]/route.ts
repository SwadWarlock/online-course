import type { NextRequest } from "next/server";
import { proxyRequest } from "@/lib/proxy-request";
import { resolveTeacherRoute } from "@/lib/teacher-routes";

/** Ustoz paneli uchun cheklangan proksi: faqat `teacher-routes.ts` ro'yxatidagi marshrutlar. */
async function handle(req: NextRequest, ctx: RouteContext<"/api/t/[...path]">) {
  const { path } = await ctx.params;
  return proxyRequest(req, resolveTeacherRoute(req.method, path));
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth-cookies";
import { isSameOrigin, jsonError } from "@/lib/bff";
import { t } from "@/lib/uz";

/** Chiqish: refresh tokenni backendda bekor qiladi va cookie'larni oʻchiradi. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError(t.errors.forbidden, 403);

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // Backend javobidan qat'i nazar foydalanuvchi baribir chiqariladi
    await api("/auth/logout", { method: "POST", body: { refreshToken } });
  }
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  return response;
}

/**
 * Admin paneli brauzerdan backendga faqat shu ro'yxatdagi amallar orqali murojaat qiladi (`/api/a/*`).
 * Faqat POST (tasdiqlash, rad etish, e'lon qilish, to'langanini belgilash, qaytarish, chekni tasdiqlash,
 * yo'nalish qo'shish). Ro'yxatda bo'lmagan hamma narsa rad etiladi.
 */
const U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const ALLOWED: RegExp[] = [
  new RegExp(`^/admin/teachers/${U}/(approve|reject)$`, "i"),
  new RegExp(`^/admin/courses/${U}/(publish|reject)$`, "i"),
  new RegExp(`^/admin/payouts/${U}/(pay|reject)$`, "i"),
  new RegExp(`^/admin/orders/${U}/refund$`, "i"),
  new RegExp(`^/admin/topups/${U}/(approve|reject)$`, "i"),
  new RegExp(`^/admin/reviews/${U}/(hide|unhide)$`, "i"),
  /^\/admin\/categories$/,
];

const SEGMENT = /^[A-Za-z0-9_-]{1,64}$/;

/** Catch-all segmentlardan backend yo'lini yasaydi; ruxsat etilmagan bo'lsa null. */
export function resolveAdminRoute(method: string, segments: string[]): string | null {
  if (method.toUpperCase() !== "POST") return null;
  if (segments.length === 0 || segments.length > 4) return null;
  if (!segments.every((s) => SEGMENT.test(s))) return null;
  const path = `/admin/${segments.join("/")}`;
  return ALLOWED.some((r) => r.test(path)) ? path : null;
}

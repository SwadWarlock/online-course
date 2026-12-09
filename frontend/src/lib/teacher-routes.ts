/**
 * Ustoz paneli brauzerdan backendga faqat shu ro'yxatdagi marshrutlar orqali murojaat qiladi
 * (`/api/t/*`). Ro'yxatda bo'lmagan hamma narsa rad etiladi: admin va boshqa foydalanuvchilarning
 * marshrutlari BFF orqali ochilib qolmaydi.
 */
const U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const ALLOWED: { methods: Method[]; path: RegExp }[] = [
  { methods: ["POST"], path: /^\/teachers\/apply$/ },
  { methods: ["GET", "PATCH"], path: /^\/teachers\/me$/ },
  { methods: ["GET"], path: /^\/teachers\/me\/earnings$/ },
  { methods: ["GET", "POST"], path: /^\/teachers\/me\/subscription$/ },

  { methods: ["GET"], path: /^\/courses\/mine$/ },
  { methods: ["POST"], path: /^\/courses$/ },
  { methods: ["GET", "PATCH"], path: new RegExp(`^/courses/${U}$`, "i") },
  { methods: ["POST"], path: new RegExp(`^/courses/${U}/(submit|archive|modules)$`, "i") },
  { methods: ["PUT"], path: new RegExp(`^/courses/${U}/modules/order$`, "i") },
  { methods: ["DELETE"], path: new RegExp(`^/courses/${U}/cover$`, "i") },

  { methods: ["PATCH", "DELETE"], path: new RegExp(`^/modules/${U}$`, "i") },
  { methods: ["POST"], path: new RegExp(`^/modules/${U}/lessons$`, "i") },
  { methods: ["PUT"], path: new RegExp(`^/modules/${U}/lessons/order$`, "i") },

  { methods: ["PATCH", "DELETE"], path: new RegExp(`^/lessons/${U}$`, "i") },
  { methods: ["GET", "DELETE"], path: new RegExp(`^/lessons/${U}/video$`, "i") },
  { methods: ["DELETE"], path: new RegExp(`^/lessons/${U}/file$`, "i") },
  { methods: ["GET", "PUT"], path: new RegExp(`^/lessons/${U}/quiz$`, "i") },

  { methods: ["POST"], path: /^\/payouts$/ },
  { methods: ["GET"], path: /^\/payouts\/mine$/ },
];

const SEGMENT = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Catch-all segmentlardan backend yo'lini yasaydi. Segmentlar faqat harf, raqam, `-` va `_`
 * dan iborat bo'lishi kerak (`..`, `/`, `%2f`, `?` va h.k. bu yerda to'xtaydi).
 * Ruxsat etilmagan bo'lsa null.
 */
export function resolveTeacherRoute(method: string, segments: string[]): string | null {
  if (segments.length === 0 || segments.length > 6) return null;
  if (!segments.every((s) => SEGMENT.test(s))) return null;
  const path = `/${segments.join("/")}`;
  const m = method.toUpperCase() as Method;
  return ALLOWED.some((r) => r.methods.includes(m) && r.path.test(path)) ? path : null;
}

import "server-only";

const API_URL = process.env.API_URL ?? "http://localhost:3000";

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; message: string; body: unknown };

interface Options {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  /** Haqiqiy mijoz IP'si (backend tezlik cheklovi uchun), `clientIp(req)` dan */
  ip?: string;
}

/**
 * Backendga soʻrov (faqat server tomonida). Xatolikda istisno tashlamaydi, natijani qaytaradi:
 * backend ishlamasa status 0, xabar umumiy matn.
 */
export async function api<T>(path: string, opts: Options = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? "GET",
      headers: {
        ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.ip ? { "x-forwarded-for": opts.ip } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });

    const text = await res.text();
    const json: unknown = text ? safeJson(text) : null;
    if (!res.ok) return { ok: false, status: res.status, message: errorMessage(json, res.status), body: json };
    return { ok: true, status: res.status, data: json as T };
  } catch {
    return { ok: false, status: 0, message: "Server bilan aloqa yoʻq", body: null };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Backend `message` ni (matn yoki massiv) bitta matnga aylantiradi. */
function errorMessage(json: unknown, status: number): string {
  const m = (json as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join(", ");
  if (typeof m === "string") return m;
  return `Xatolik (${status})`;
}

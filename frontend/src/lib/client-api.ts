import { t } from "./uz";

/** Backend xatosi: `messages` ichida foydalanuvchiga moʻljallangan matnlar (bir nechta boʻlishi mumkin). */
export class ClientApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly messages: string[],
  ) {
    super(messages[0] ?? t.common.error);
  }
}

export function errorText(e: unknown): string {
  if (e instanceof ClientApiError) return e.messages.join(". ");
  return e instanceof Error && e.message ? e.message : t.common.error;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Ustoz paneli soʻrovi: `/api/t/*` (cheklangan BFF proksi) orqali. */
export async function tapi<T = unknown>(method: Method, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/t${path}`, {
    method,
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
  if (!res.ok) {
    const m = data?.message;
    throw new ClientApiError(res.status, Array.isArray(m) ? m.map(String) : typeof m === "string" ? [m] : [t.common.error]);
  }
  return data as T;
}

/** Admin paneli amali: `/api/a/*` (faqat ro'yxatdagi POST amallar). `path` — `/admin` dan keyingi qism. */
export async function aapi<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/a${path}`, {
    method: "POST",
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
  if (!res.ok) {
    const m = data?.message;
    throw new ClientApiError(res.status, Array.isArray(m) ? m.map(String) : typeof m === "string" ? [m] : [t.common.error]);
  }
  return data as T;
}

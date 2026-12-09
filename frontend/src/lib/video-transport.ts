import { UploadHttpError, type Store, type Transport } from "./chunked-upload";

function message(text: string): string {
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (typeof m === "string") return m;
    if (Array.isArray(m)) return m.map(String).join(". ");
  } catch {
    /* JSON emas */
  }
  return "Xatolik yuz berdi";
}

async function json<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    const received = (() => {
      try {
        const r = (JSON.parse(text) as { received?: unknown }).received;
        return typeof r === "number" ? r : undefined;
      } catch {
        return undefined;
      }
    })();
    throw new UploadHttpError(res.status, message(text), received);
  }
  return JSON.parse(text) as T;
}

/** Brauzer → BFF (`/api/upload/video-session/*`) orqali bo'laklab yuklash */
export function videoTransport(lessonId: string): Transport {
  const base = `/api/upload/video-session/${lessonId}`;
  return {
    async refreshSession() {
      await fetch("/api/session");
    },
    async start(size, fileName) {
      return json(await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ size, fileName }) }));
    },
    async status(uploadId) {
      const res = await fetch(`${base}/${uploadId}`);
      if (res.status === 404) return null;
      return json(res);
    },
    chunk(uploadId, offset, blob, onSent, signal) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", `${base}/${uploadId}?offset=${offset}`);
        xhr.setRequestHeader("content-type", "application/octet-stream");
        xhr.upload.onprogress = (e) => e.lengthComputable && onSent(e.loaded);
        xhr.onload = () => {
          if (xhr.status === 200) {
            try {
              return resolve({ received: (JSON.parse(xhr.responseText) as { received: number }).received });
            } catch {
              return reject(new TypeError("javob notoʻgʻri"));
            }
          }
          let received: number | undefined;
          try {
            const r = (JSON.parse(xhr.responseText) as { received?: unknown }).received;
            if (typeof r === "number") received = r;
          } catch {
            /* JSON emas */
          }
          reject(new UploadHttpError(xhr.status, message(xhr.responseText), received));
        };
        xhr.onerror = () => reject(new TypeError("network"));
        xhr.ontimeout = () => reject(new TypeError("network"));
        xhr.onabort = () => reject(new DOMException("abort", "AbortError"));
        signal?.addEventListener("abort", () => xhr.abort(), { once: true });
        xhr.send(blob);
      });
    },
    async complete(uploadId) {
      await json(await fetch(`${base}/${uploadId}/complete`, { method: "POST" }));
    },
  };
}

/** Yuklash sessiyasi shu brauzerda saqlanadi: sahifa yopilsa ham keyingi safar davom etadi */
export function localSessionStore(lessonId: string): Store {
  const key = `kh-video-upload:${lessonId}`;
  return {
    get() {
      try {
        const v = JSON.parse(localStorage.getItem(key) ?? "null") as { uploadId?: unknown; sig?: unknown } | null;
        return v && typeof v.uploadId === "string" && typeof v.sig === "string" ? { uploadId: v.uploadId, sig: v.sig } : null;
      } catch {
        return null;
      }
    },
    set(v) {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* xotira to'la yoki yopiq: davom ettirish ishlamaydi, yuklash esa ishlayveradi */
      }
    },
    clear() {
      try {
        localStorage.removeItem(key);
      } catch {
        /* e'tiborsiz */
      }
    },
  };
}

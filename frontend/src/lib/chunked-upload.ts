/**
 * Katta videoni bo'laklab yuklash (davom ettiriladigan). Tarmoq uzilsa yoki sahifa yopilsa, keyingi safar
 * shu fayl tanlanganda yuklash server qabul qilgan joydan davom etadi. Transport almashtiriladi (test uchun).
 */
export class UploadHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly received?: number,
  ) {
    super(message);
  }
}

export interface Transport {
  refreshSession(): Promise<void>;
  start(size: number, fileName: string): Promise<{ uploadId: string; chunkSize: number; received: number }>;
  /** Sessiya topilmasa (muddati tugagan) null */
  status(uploadId: string): Promise<{ received: number; size: number; chunkSize: number } | null>;
  chunk(uploadId: string, offset: number, blob: Blob, onSent: (bytes: number) => void, signal?: AbortSignal): Promise<{ received: number }>;
  complete(uploadId: string): Promise<void>;
}

export interface Store {
  get(): { uploadId: string; sig: string } | null;
  set(v: { uploadId: string; sig: string }): void;
  clear(): void;
}

export interface UploadFile {
  name: string;
  size: number;
  lastModified: number;
  slice(start: number, end: number): Blob;
}

export interface Options {
  store: Store;
  onProgress: (fraction: number) => void;
  signal?: AbortSignal;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const REFRESH_EVERY_MS = 4 * 60_000;
const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

export async function chunkedUpload(transport: Transport, file: UploadFile, opts: Options): Promise<void> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const maxRetries = opts.maxRetries ?? 5;
  const sig = `${file.name}|${file.size}|${file.lastModified}`;
  let lastRefresh = 0;

  const refresh = async () => {
    if (now() - lastRefresh > REFRESH_EVERY_MS) {
      await transport.refreshSession().catch(() => undefined);
      lastRefresh = now();
    }
  };

  async function begin(): Promise<{ uploadId: string; chunkSize: number; offset: number }> {
    const saved = opts.store.get();
    if (saved && saved.sig === sig) {
      const st = await transport.status(saved.uploadId).catch(() => null);
      if (st && st.size === file.size && st.received <= file.size) return { uploadId: saved.uploadId, chunkSize: st.chunkSize, offset: st.received };
      opts.store.clear();
    }
    const s = await transport.start(file.size, file.name);
    opts.store.set({ uploadId: s.uploadId, sig });
    return { uploadId: s.uploadId, chunkSize: s.chunkSize, offset: s.received };
  }

  await refresh();
  let session = await begin();
  let restarts = 0;
  let failures = 0;
  opts.onProgress(session.offset / file.size);

  while (session.offset < file.size) {
    if (opts.signal?.aborted) throw new DOMException("abort", "AbortError");
    await refresh();
    const blob = file.slice(session.offset, Math.min(session.offset + session.chunkSize, file.size));
    try {
      const r = await transport.chunk(session.uploadId, session.offset, blob, (sent) => opts.onProgress((session.offset + sent) / file.size), opts.signal);
      session.offset = r.received;
      failures = 0;
      opts.onProgress(session.offset / file.size);
    } catch (e) {
      if (isAbort(e)) throw e;
      if (e instanceof UploadHttpError) {
        if (e.status === 409 && typeof e.received === "number") {
          session.offset = e.received; // server qaysi joyda ekanini aytdi: shu yerdan davom etamiz
          continue;
        }
        if (e.status === 404 && restarts < 1) {
          // Sessiya yo'qolgan (muddati tugagan): boshidan
          restarts++;
          opts.store.clear();
          session = await begin();
          continue;
        }
        if (e.status >= 400 && e.status < 500) throw e; // fayl/ruxsat xatosi: qayta urinish befoyda
      }
      // Tarmoq xatosi yoki 5xx: kutib, qayta urinamiz; avval serverdagi haqiqiy joyni aniqlaymiz
      failures++;
      if (failures > maxRetries) throw e;
      await sleep(Math.min(1000 * 2 ** (failures - 1), 15_000));
      const st = await transport.status(session.uploadId).catch(() => undefined);
      if (st) session.offset = st.received;
      else if (st === null && restarts < 1) {
        restarts++;
        opts.store.clear();
        session = await begin();
      }
    }
  }

  await transport.complete(session.uploadId);
  opts.store.clear();
  opts.onProgress(1);
}

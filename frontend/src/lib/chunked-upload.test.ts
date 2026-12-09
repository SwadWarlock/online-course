import { describe, expect, it } from "vitest";
import { chunkedUpload, UploadHttpError, type Store, type Transport, type UploadFile } from "./chunked-upload";

const SIZE = 10;
const file = (size = SIZE): UploadFile => ({ name: "dars.mp4", size, lastModified: 123, slice: (a, b) => new Blob([new Uint8Array(b - a)]) });
const memStore = (init: { uploadId: string; sig: string } | null = null): Store & { value: { uploadId: string; sig: string } | null } => {
  const s = { value: init, get: () => s.value, set: (v: { uploadId: string; sig: string }) => void (s.value = v), clear: () => void (s.value = null) };
  return s;
};

/** Server taqlidi: faqat `received` dan keyingi bo'lakni qabul qiladi */
function fakeServer(opts: { chunk?: number; failChunks?: Set<number>; lost?: boolean } = {}) {
  const log: string[] = [];
  let received = 0;
  let calls = 0;
  const t: Transport = {
    async refreshSession() { log.push("refresh"); },
    async start(size) { log.push(`start:${size}`); received = 0; return { uploadId: "u1", chunkSize: opts.chunk ?? 4, received: 0 }; },
    async status(id) {
      log.push(`status:${id}`);
      if (opts.lost) return null;
      return { received, size: SIZE, chunkSize: opts.chunk ?? 4 };
    },
    async chunk(_id, offset, blob, onSent) {
      calls++;
      log.push(`chunk:${offset}+${blob.size}`);
      if (opts.failChunks?.has(calls)) throw new TypeError("network"); // tarmoq uzildi
      if (offset !== received) throw new UploadHttpError(409, "joy", received);
      onSent(blob.size);
      received += blob.size;
      return { received };
    },
    async complete() { log.push("complete"); },
  };
  return { t, log, get received() { return received; } };
}
const noSleep = async () => undefined;

describe("chunkedUpload", () => {
  it("bo'laklarga bo'lib yuboradi, progress oshadi va yakunlaydi", async () => {
    const s = fakeServer({ chunk: 4 });
    const progress: number[] = [];
    await chunkedUpload(s.t, file(), { store: memStore(), onProgress: (f) => progress.push(f), sleep: noSleep });
    expect(s.log.filter((l) => l.startsWith("chunk"))).toEqual(["chunk:0+4", "chunk:4+4", "chunk:8+2"]);
    expect(s.log.at(-1)).toBe("complete");
    expect(progress.at(-1)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress); // kamaymaydi
  });

  it("tarmoq uzilsa qayta urinadi va serverdagi haqiqiy joydan davom etadi", async () => {
    const s = fakeServer({ chunk: 4, failChunks: new Set([2, 3]) });
    await chunkedUpload(s.t, file(), { store: memStore(), onProgress: () => undefined, sleep: noSleep });
    expect(s.received).toBe(SIZE);
    expect(s.log.at(-1)).toBe("complete");
    expect(s.log.filter((l) => l.startsWith("status")).length).toBeGreaterThanOrEqual(2);
  });

  it("juda ko'p ketma-ket xato bo'lsa to'xtaydi (xato qaytaradi)", async () => {
    const s = fakeServer({ chunk: 4, failChunks: new Set([1, 2, 3, 4, 5, 6, 7, 8]) });
    await expect(chunkedUpload(s.t, file(), { store: memStore(), onProgress: () => undefined, sleep: noSleep, maxRetries: 3 })).rejects.toThrow("network");
    expect(s.log).not.toContain("complete");
  });

  it("saqlangan sessiya bo'lsa (xuddi shu fayl) davom etadi: boshidan yubormaydi", async () => {
    const s = fakeServer({ chunk: 4 });
    // oldingi urinishda 8 bayt yuborilgan
    await s.t.start(SIZE, "x");
    await s.t.chunk("u1", 0, new Blob([new Uint8Array(4)]), () => undefined);
    await s.t.chunk("u1", 4, new Blob([new Uint8Array(4)]), () => undefined);
    s.log.length = 0;
    const store = memStore({ uploadId: "u1", sig: "dars.mp4|10|123" });
    await chunkedUpload(s.t, file(), { store, onProgress: () => undefined, sleep: noSleep });
    expect(s.log.filter((l) => l.startsWith("start"))).toEqual([]);
    expect(s.log.filter((l) => l.startsWith("chunk"))).toEqual(["chunk:8+2"]);
    expect(store.value).toBeNull(); // yakunlangach tozalanadi
  });

  it("boshqa fayl tanlansa eski sessiya e'tiborga olinmaydi (yangi boshlanadi)", async () => {
    const s = fakeServer({ chunk: 4 });
    const store = memStore({ uploadId: "u1", sig: "boshqa.mp4|10|123" });
    await chunkedUpload(s.t, file(), { store, onProgress: () => undefined, sleep: noSleep });
    expect(s.log).toContain("start:10");
  });

  it("sessiya serverda yo'qolgan bo'lsa (404) bir marta boshidan boshlaydi", async () => {
    const s = fakeServer({ chunk: 4, lost: true });
    const store = memStore({ uploadId: "eski", sig: "dars.mp4|10|123" });
    await chunkedUpload(s.t, file(), { store, onProgress: () => undefined, sleep: noSleep });
    expect(s.log).toContain("start:10");
    expect(s.log.at(-1)).toBe("complete");
  });

  it("fayl xatosi (413/400) qayta urinilmaydi", async () => {
    const t: Transport = { ...fakeServer().t, chunk: async () => { throw new UploadHttpError(413, "katta"); } };
    await expect(chunkedUpload(t, file(), { store: memStore(), onProgress: () => undefined, sleep: noSleep })).rejects.toMatchObject({ status: 413 });
  });

  it("to'xtatilsa AbortError, sessiya saqlanadi (keyin davom etish uchun)", async () => {
    const s = fakeServer({ chunk: 4 });
    const ctl = new AbortController();
    const store = memStore();
    const t: Transport = { ...s.t, chunk: async (...a) => { const r = await s.t.chunk(...a); ctl.abort(); return r; } };
    await expect(chunkedUpload(t, file(), { store, onProgress: () => undefined, signal: ctl.signal, sleep: noSleep })).rejects.toMatchObject({ name: "AbortError" });
    expect(store.value).not.toBeNull();
  });

  it("uzoq yuklashda sessiya tokeni vaqti-vaqti bilan yangilanadi", async () => {
    const s = fakeServer({ chunk: 1 });
    let time = 0;
    await chunkedUpload(s.t, file(), { store: memStore(), onProgress: () => undefined, sleep: noSleep, now: () => (time += 100_000) });
    expect(s.log.filter((l) => l === "refresh").length).toBeGreaterThan(2);
  });
});

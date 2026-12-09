import { expect, type APIRequestContext, type BrowserContext } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const BACKEND = process.env.BACKEND_URL ?? "http://localhost:3000";
export const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3001";

/** `npm run dev:seed` yaratgan demo foydalanuvchilar va kurs */
export const DEMO = {
  teacher: "+998901000001",
  student: "+998901000002", // kursni sotib olgan
  applicant: "+998901000003", // hali sotib olmagan; ustoz arizasi kutilmoqda
  newcomer: "+998901000004", // arizasiz
  admin: "+998901000005", // demo admin
  wallet: "+998901000008", // hamyon testlari uchun (balans 0)
  slug: "demo-python-asoslari",
  title: "Demo: Python asoslari",
};

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Backendning ishlab chiqish kirishi (DEV_LOGIN=true): Telegram botsiz haqiqiy token juftligi */
export async function devLogin(request: APIRequestContext, phone: string): Promise<Tokens> {
  const res = await request.post(`${BACKEND}/dev/login`, { data: { phone } });
  expect(res.status(), `dev/login ${phone}: demo ma'lumot yaratilganmi (npm run dev:seed)? DEV_LOGIN=true mi?`).toBe(200);
  return (await res.json()) as Tokens;
}

/** Frontend cookie'larini qoʻyib, brauzerni shu foydalanuvchi sifatida kiritadi */
export async function signIn(context: BrowserContext, request: APIRequestContext, phone: string, opts: { accessOnly?: boolean; refreshOnly?: boolean } = {}) {
  const t = await devLogin(request, phone);
  const url = new URL(FRONTEND);
  const base = { domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" as const, secure: false };
  const cookies = [];
  if (!opts.refreshOnly) cookies.push({ ...base, name: "kh_at", value: t.accessToken });
  if (!opts.accessOnly) cookies.push({ ...base, name: "kh_rt", value: t.refreshToken });
  await context.addCookies(cookies);
  return t;
}

/** Demo admin sifatida backend API'si (arizalar va kurslarni tasdiqlash) */
export async function adminApi(request: APIRequestContext) {
  const t = await devLogin(request, DEMO.admin);
  const headers = { authorization: `Bearer ${t.accessToken}` };
  return {
    post: (path: string, data: object = {}) => request.post(`${BACKEND}${path}`, { headers, data }),
    get: (path: string) => request.get(`${BACKEND}${path}`, { headers }),
  };
}

/** Foydalanuvchi ID si (token orqali /me dan) */
export async function userId(request: APIRequestContext, phone: string): Promise<string> {
  const t = await devLogin(request, phone);
  const res = await request.get(`${BACKEND}/me`, { headers: { authorization: `Bearer ${t.accessToken}` } });
  return ((await res.json()) as { id: string }).id;
}

/** 1x1 haqiqiy PNG (brauzer ko'rsata oladi) + har safar boshqacha bo'lishi uchun tasodifiy dum */
export function receiptPng(): Buffer {
  const base = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  return Buffer.concat([base, Buffer.from(Math.random().toString(36).slice(2, 10))]);
}

/** Foydalanuvchi hisobini API orqali to'ldiradi: chek yuborish + admin tasdig'i (testlarni tayyorlash uchun) */
export async function fundWallet(request: APIRequestContext, phone: string, amount: number) {
  const tokens = await devLogin(request, phone);
  const res = await request.post(`${BACKEND}/wallet/topups?amount=${amount}`, {
    headers: { authorization: `Bearer ${tokens.accessToken}`, "content-type": "image/png" },
    data: receiptPng(),
  });
  expect(res.status(), "chek yuborilmadi").toBe(201);
  const { id } = (await res.json()) as { id: string };
  const admin = await adminApi(request);
  expect((await admin.post(`/admin/topups/${id}/approve`)).status()).toBe(200);
}

/** Demo ustozning yangi kursini API orqali tayyorlab, admin sifatida eʼlon qiladi (testlar uchun). Narx so'mda. */
export async function publishTestCourse(request: APIRequestContext, price = 10_000) {
  const teacher = await devLogin(request, DEMO.teacher);
  const headers = { authorization: `Bearer ${teacher.accessToken}` };
  const post = async (path: string, data: object) => {
    const res = await request.post(`${BACKEND}${path}`, { headers, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBeLessThan(300);
    return (await res.json()) as { id: string; slug: string };
  };
  const title = `Test kursi ${Math.random().toString(36).slice(2, 8)}`;
  const course = await post("/courses", {
    title,
    description: "Bu kurs avtomatik test uchun yaratildi va undan keyin oʻchirib tashlanishi mumkin. Tavsif kamida 50 belgi.",
    price,
  });
  const mod = await post(`/courses/${course.id}/modules`, { title: "Birinchi modul" });
  await post(`/modules/${mod.id}/lessons`, { title: "Matnli dars", type: "TEXT", content: "Dars matni" });
  await post(`/courses/${course.id}/submit`, {});
  const admin = await adminApi(request);
  expect((await admin.post(`/admin/courses/${course.id}/publish`)).status()).toBeLessThan(300);
  const me = await request.get(`${BACKEND}/teachers/me`, { headers });
  const { referralCode } = (await me.json()) as { referralCode: string };
  return { id: course.id, slug: course.slug, title, referralCode };
}

/** 3 soniyalik haqiqiy video (ffmpeg) */
export function makeSampleVideo(): { file: string; bytes: Buffer } {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "kh-e2e-")), "sample.mp4");
  const r = spawnSync("ffmpeg", [
    "-y", "-f", "lavfi", "-i", "testsrc=duration=3:size=640x360:rate=24",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
  ]);
  if (r.status !== 0) throw new Error("ffmpeg ishlamadi: sinov videosi yaratilmadi");
  return { file, bytes: readFileSync(file) };
}

import { spawnSync } from "node:child_process";
import path from "node:path";

const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3001";

/**
 * Testlar bir xil holatdan boshlansin: demo ma'lumot qayta yaratiladi (backend `dev:seed --reset`),
 * keyin saytning katalog keshi bekor qilinadi (aks holda sayt eski kurs ID sini ko'rsatib turadi).
 * Faqat demo telefonlarga (+99890100000x) tegadi. O'tkazib yuborish: E2E_SKIP_SEED=1.
 */
export default async function globalSetup() {
  if (process.env.E2E_SKIP_SEED === "1") return;
  const backend = path.resolve(process.cwd(), "../backend");
  const r = spawnSync(process.execPath, ["dist/scripts/dev-seed.js", "--reset"], { cwd: backend, encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(`Demo ma'lumotni tiklab bo'lmadi (backend qurilganmi: npm run build? DEV_LOGIN=true mi?):\n${r.stderr}`);
  }

  const secret = process.env.REVALIDATE_SECRET ?? "dev-revalidate-secret-local";
  try {
    const res = await fetch(`${FRONTEND}/api/revalidate`, { method: "POST", headers: { "x-revalidate-secret": secret } });
    if (!res.ok) console.warn(`Katalog keshi bekor qilinmadi (${res.status}): frontend .env.local da REVALIDATE_SECRET bormi?`);
  } catch {
    console.warn("Frontend ishlamayapti: katalog keshi bekor qilinmadi.");
  }
}

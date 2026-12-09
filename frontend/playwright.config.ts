import { defineConfig } from "@playwright/test";

/**
 * Brauzer testlari haqiqiy backend va frontend bilan ishlaydi (soxta emas).
 * Oldindan kerak: docker compose up -d, backend (DEV_LOGIN=true), `npm run dev:seed`, frontend (next start / next dev).
 * Haqiqiy Chrome ishlatiladi (H.264 videoni ijro etish uchun); boshqasi: PW_CHANNEL=msedge.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.FRONTEND_URL ?? "http://localhost:3001",
    channel: process.env.PW_CHANNEL ?? "chrome",
    launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
    locale: "uz",
    trace: "retain-on-failure",
  },
});

import { test } from "@playwright/test";
import { BACKEND, DEMO, devLogin, receiptPng, signIn } from "./helpers";

/** Qoʻlda koʻrib chiqish uchun skrinshotlar: SHOTS_DIR=<papka> npx playwright test e2e/screenshots.spec.ts */
const DIR = process.env.SHOTS_DIR;
test.skip(!DIR, "SHOTS_DIR berilmagan");

const sizes = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
};

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    test(`mehmon sahifalari (${name})`, async ({ page }) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-1-home.png`, fullPage: true });

      await page.goto("/kurslar");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-2-catalog.png`, fullPage: true });

      await page.goto(`/kurslar/${DEMO.slug}`);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-3-course.png`, fullPage: true });

      await page.goto("/kirish");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-4-login.png`, fullPage: true });
    });

    test(`ustoz sahifalari (${name})`, async ({ page, context, request }) => {
      // Ariza formasi (arizasiz yangi foydalanuvchi)
      await signIn(context, request, DEMO.newcomer);
      await page.goto("/ustoz");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-7-teacher-apply.png`, fullPage: true });
      await context.clearCookies();

      await signIn(context, request, DEMO.teacher);
      await page.goto("/ustoz/kurslar");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-8-teacher-courses.png`, fullPage: true });

      await page.getByRole("link", { name: /Demo: Python asoslari/ }).click();
      await page.getByRole("heading", { name: "Kurs dasturi" }).waitFor({ timeout: 45_000 });
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-9-teacher-editor.png`, fullPage: true });

      await page.goto("/ustoz/daromad");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-10-teacher-earnings.png`, fullPage: true });
    });

    test(`hamyon sahifalari (${name})`, async ({ page, context, request }) => {
      // Kutilayotgan chek: foydalanuvchi va admin ko'rinishlari uchun
      const tokens = await devLogin(request, DEMO.wallet);
      await request.post(`${BACKEND}/wallet/topups?amount=200000&note=Humo kartasidan`, {
        headers: { authorization: `Bearer ${tokens.accessToken}`, "content-type": "image/png" },
        data: receiptPng(),
      });
      await signIn(context, request, DEMO.wallet);
      await page.goto("/hamyon?need=150000&next=%2Fkurslar%2Fdemo-python-asoslari");
      await page.getByTestId("wallet-balance").waitFor({ timeout: 45_000 });
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-15-wallet.png`, fullPage: true });

      await context.clearCookies();
      await signIn(context, request, DEMO.admin);
      await page.goto("/admin/tolovlar");
      await page.getByRole("navigation", { name: "Admin paneli" }).waitFor({ timeout: 45_000 });
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-16-admin-topups.png`, fullPage: true });
    });

    test(`admin sahifalari (${name})`, async ({ page, context, request }) => {
      await signIn(context, request, DEMO.admin);
      const pages: [string, string][] = [
        ["/admin", "11-admin-dashboard"],
        ["/admin/ustozlar", "12-admin-teachers"],
        ["/admin/yechishlar?status=REQUESTED", "13-admin-payouts"],
        ["/admin/buyurtmalar", "14-admin-orders"],
      ];
      for (const [url, file] of pages) {
        await page.goto(url);
        await page.getByRole("navigation", { name: "Admin paneli" }).waitFor({ timeout: 45_000 });
        await page.waitForLoadState("networkidle");
        await page.screenshot({ path: `${DIR}/${name}-${file}.png`, fullPage: true });
      }
    });

    test(`oʻquvchi sahifalari (${name})`, async ({ page, context, request }) => {
      await signIn(context, request, DEMO.student);
      await page.goto("/kabinet");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${DIR}/${name}-5-cabinet.png`, fullPage: true });

      await page.getByRole("link", { name: "Davom etish" }).click();
      await page.getByRole("link", { name: /^O.zgaruvchilar/ }).click();
      await page.locator("video").evaluate((v: HTMLVideoElement) => new Promise<void>((res) => {
        if (v.readyState >= 2) return res();
        v.addEventListener("loadeddata", () => res(), { once: true });
      }));
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/${name}-6-learn-video.png`, fullPage: true });
    });
  });
}

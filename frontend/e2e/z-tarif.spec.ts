import { expect, test } from "@playwright/test";
import { DEMO, fundWallet, signIn } from "./helpers";
import { t } from "../src/lib/uz";

// Fayl nomi "z-" bilan: demo ustoz tarifi oʻzgaradi, shuning uchun oxirida ishlaydi (keyingi ishga tushirishda seed tiklaydi)
test.describe("Ustoz tarifi", () => {
  test("balans yetmasa hamyonga yoʻnaltiriladi; toʻldirilgach Pro olinadi, balans kamayadi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.teacher);
    await page.goto("/ustoz/tarif");
    await expect(page.getByTestId("current-plan")).toHaveText(t.teacher.planNames.START);
    await expect(page.getByRole("link", { name: /Hamyonni toʻldirish/ }).first()).toBeVisible();

    // Hamyon boʻsh: Pro sotib olib boʻlmaydi
    const pro = page.getByRole("region", { name: t.teacher.planNames.PRO });
    await pro.getByRole("button", { name: t.teacher.planBuy }).click();
    await expect(page.getByRole("alert").filter({ hasText: /yetarli emas/ })).toBeVisible();
    await expect(pro.getByRole("link", { name: new RegExp(t.teacher.planTopUp) })).toBeVisible();

    // Hamyon toʻldiriladi (chek + admin tasdigʻi), keyin sotib olinadi
    await fundWallet(request, DEMO.teacher, 250_000);
    await page.reload();
    await expect(page.getByTestId("plan-balance")).toHaveText("250 000 soʻm");
    await page.getByRole("region", { name: t.teacher.planNames.PRO }).getByRole("button", { name: t.teacher.planBuy }).click();
    await expect(page.getByTestId("current-plan")).toHaveText(t.teacher.planNames.PRO);
    await expect(page.getByTestId("plan-balance")).toHaveText("51 000 soʻm");
    await expect(page.getByRole("heading", { name: t.teacher.planHistory })).toBeVisible();
  });

  test("tarif sahifasi faqat ustozga ochiq", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/ustoz/tarif");
    await expect(page.getByTestId("current-plan")).toHaveCount(0);
  });
});

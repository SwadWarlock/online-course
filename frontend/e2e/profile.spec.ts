import { expect, test } from "@playwright/test";
import { DEMO, signIn } from "./helpers";
import { t } from "../src/lib/uz";

test.describe("Profil", () => {
  test("o‘quvchi ismini o‘zgartiradi; telefon ko‘rinadi, noto‘g‘ri ism rad etiladi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/profil");
    await expect(page.getByTestId("profile-phone")).toHaveText(DEMO.student);
    const input = page.getByLabel(t.profile.name);
    const save = page.getByRole("button", { name: t.profile.save });

    await expect(async () => {
      await input.fill("<b>Ali</b>");
      await save.click();
      await expect(page.getByRole("alert").filter({ hasText: /harf/ })).toBeVisible({ timeout: 4000 });
    }).toPass({ timeout: 25_000 });

    await input.fill("Dilshod Rahimov");
    await save.click();
    await expect(page.getByText(t.profile.saved)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(t.profile.name)).toHaveValue("Dilshod Rahimov");
  });

  test("ustoz tanishtiruvini yangilaydi; o‘quvchida bu bo‘lim yo‘q", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.teacher);
    await page.goto("/profil");
    const bio = page.getByLabel(t.profile.bio);
    const text = `Yangilangan tanishtiruv ${Date.now()}: amaliy tajribali ustoz.`;
    await expect(async () => {
      await bio.fill(text);
      await expect(bio).toHaveValue(text, { timeout: 1500 }); // gidratatsiya qiymatni qaytarib qoʻysa, qayta uriniladi
      await page.waitForTimeout(300);
      await expect(bio).toHaveValue(text, { timeout: 1500 });
      await page.getByRole("button", { name: t.profile.save }).last().click();
      await expect(page.getByText(t.profile.saved)).toBeVisible({ timeout: 4000 });
    }).toPass({ timeout: 25_000 });
    await page.reload();
    await expect(page.getByLabel(t.profile.bio)).toHaveValue(text);

    await context.clearCookies();
    await signIn(context, request, DEMO.student);
    await page.goto("/profil");
    await expect(page.getByLabel(t.profile.bio)).toHaveCount(0);
  });

  test("kirmagan foydalanuvchi kirish sahifasiga yo‘naltiriladi; BFF CSRFdan himoyalangan", async ({ page, request }) => {
    await page.goto("/profil");
    await expect(page).toHaveURL(/\/kirish\?next=%2Fprofil/);
    const res = await request.patch("/api/profile", { data: { name: "Hacker" }, headers: { origin: "http://evil.example" } });
    expect(res.status()).toBe(403);
  });
});

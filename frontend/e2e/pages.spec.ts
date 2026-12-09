import { expect, test } from "@playwright/test";
import { t } from "../src/lib/uz";

test.describe("Huquqiy sahifalar va ustozlar uchun qoʻllanma", () => {
  for (const [path, title] of [
    ["/shartlar", t.legal.terms],
    ["/maxfiylik", t.legal.privacy],
    ["/oferta", t.legal.offer],
  ] as const) {
    test(`${path}: ochiladi, namunaviy ogohlantirish va toʻldirilishi kerak joylar bor`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("note")).toContainText("namunaviy");
      expect(await page.locator("mark[data-placeholder]").count()).toBeGreaterThan(0);
    });
  }

  test("ustozlar uchun qoʻllanma: 6 qadam, ustoz boʻlish havolasi", async ({ page }) => {
    await page.goto("/ustozlar-uchun");
    await expect(page.getByRole("heading", { level: 1, name: t.teacherGuide.title })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Ariza yuboring" })).toBeVisible();
    await expect(page.getByRole("link", { name: t.nav.becomeTeacher }).first()).toHaveAttribute("href", "/ustoz");
  });

  test("pastki qismdagi havolalar va kirish sahifasidagi rozilik matni", async ({ page }) => {
    await page.goto("/kirish");
    await expect(page.getByText(t.legal.consent)).toBeVisible();
    for (const name of [t.legal.terms, t.legal.privacy, t.legal.offer, t.teacherGuide.title, t.certificate.verifyTitle]) {
      await expect(page.getByRole("navigation", { name: t.footer.links }).getByRole("link", { name })).toBeVisible();
    }
  });
});

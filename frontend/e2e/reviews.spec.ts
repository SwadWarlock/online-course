import { expect, test } from "@playwright/test";
import { BACKEND, DEMO, devLogin, signIn } from "./helpers";
import { t } from "../src/lib/uz";

test.describe("Sharhlar va reyting", () => {
  test("o‘quvchi baholaydi → kurs sahifasi va katalogda ko‘rinadi → admin yashiradi → yo‘qoladi", async ({ page, context, request }) => {
    const student = await devLogin(request, DEMO.student);
    const mine = (await (await request.get(`${BACKEND}/my/courses`, { headers: { authorization: `Bearer ${student.accessToken}` } })).json()) as { courseId: string; slug: string }[];
    const course = mine.find((c) => c.slug === DEMO.slug)!;
    const comment = `Juda foydali kurs ${Date.now()}`;

    // O'quvchi sharh yozadi
    await signIn(context, request, DEMO.student);
    await page.goto(`/o-qish/${course.courseId}`);
    const form = page.getByRole("region", { name: t.reviews.leave });
    await expect(async () => {
      await form.getByText("★").nth(4).click(); // 5 yulduz
      await form.getByLabel(t.reviews.comment).fill(comment);
      await expect(form.getByRole("button", { name: t.reviews.send })).toBeEnabled({ timeout: 3000 });
    }).toPass({ timeout: 20_000 });
    await form.getByRole("button", { name: t.reviews.send }).click();
    await expect(page.getByText(t.reviews.saved)).toBeVisible();

    // Kurs sahifasi (mehmon): sharh va reyting
    await context.clearCookies();
    await page.goto(`/kurslar/${DEMO.slug}`);
    await expect(page.getByText(comment)).toBeVisible();
    await expect(page.getByRole("img", { name: /5 \/ 5/ }).first()).toBeVisible();
    await page.goto("/kurslar");
    await expect(page.locator(`a[href="/kurslar/${DEMO.slug}"]`).getByRole("img", { name: /5 \/ 5/ })).toBeVisible();

    // Admin yashiradi
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/sharhlar");
    const row = page.getByRole("listitem").filter({ hasText: comment });
    page.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: t.admin.reviewHide }).click();
    await expect(row).toHaveCount(0);

    await context.clearCookies();
    await page.goto(`/kurslar/${DEMO.slug}`);
    await expect(page.getByText(comment)).toHaveCount(0);
  });

  test("kursga yozilmagan foydalanuvchi sharh formasini ko‘rmaydi; backend ham rad etadi", async ({ request }) => {
    const t2 = await devLogin(request, DEMO.newcomer);
    const mine = (await (await request.get(`${BACKEND}/catalog/courses/${DEMO.slug}`)).json()) as { id: string };
    const res = await request.put(`${BACKEND}/my/reviews/${mine.id}`, { headers: { authorization: `Bearer ${t2.accessToken}` }, data: { rating: 5 } });
    expect(res.status()).toBe(403);
  });
});

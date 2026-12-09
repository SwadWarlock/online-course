import { expect, test } from "@playwright/test";
import { BACKEND, DEMO, devLogin, signIn } from "./helpers";
import { t } from "../src/lib/uz";

test.describe("Sertifikat", () => {
  test("kursni tugatgan o‘quvchi sertifikat oladi; ommaviy sahifada tekshiriladi; kod orqali topiladi", async ({ page, context, request }) => {
    const student = await devLogin(request, DEMO.student);
    const h = { authorization: `Bearer ${student.accessToken}` };
    const mine = (await (await request.get(`${BACKEND}/my/courses`, { headers: h })).json()) as { courseId: string; slug: string }[];
    const course = mine.find((c) => c.slug === DEMO.slug)!;
    const learn = (await (await request.get(`${BACKEND}/learn/courses/${course.courseId}`, { headers: h })).json()) as { modules: { lessons: { id: string }[] }[]; certificateCode: string | null };
    expect(learn.certificateCode).toBeNull();

    // Hamma darsni tugatamiz (video darslarni ham "tugatildi" deb belgilash mumkin)
    for (const l of learn.modules.flatMap((m) => m.lessons)) {
      const r = await request.put(`${BACKEND}/learn/lessons/${l.id}/progress`, { headers: h, data: { watchedSec: 0, completed: true } });
      expect(r.status()).toBe(200);
    }

    await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    const link = page.getByRole("link", { name: t.certificate.myCertificate, exact: true });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/sertifikat\/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const code = (await page.getByTestId("certificate-code").textContent())!;
    await expect(page.getByTestId("certificate-student")).toHaveText("Demo O‘quvchi");
    await expect(page.getByTestId("certificate-course")).toContainText(DEMO.title);
    await expect(page.getByRole("button", { name: t.certificate.print })).toBeVisible();

    // O'qish sahifasida ham nishon bor
    await page.goto(`/o-qish/${course.courseId}`);
    await expect(page.getByTestId("certificate-banner")).toBeVisible();

    // Mehmon (kirishsiz) kod orqali tekshiradi: kichik harf va defissiz ham ishlaydi
    await context.clearCookies();
    await page.goto("/");
    await page.getByRole("link", { name: t.certificate.verifyTitle }).click();
    await page.getByLabel(t.certificate.code).fill(code.toLowerCase().replace(/-/g, " "));
    await page.getByRole("button", { name: t.certificate.verifyButton }).click();
    await expect(page.getByTestId("certificate-code")).toHaveText(code);
    await expect(page.getByTestId("certificate-student")).toHaveText("Demo O‘quvchi");
    expect(await page.locator('meta[name="robots"]').first().getAttribute("content")).toContain("noindex");

    // Ijtimoiy tarmoq rasmi
    const og = await request.get(`${page.url()}/opengraph-image`);
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toBe("image/png");
  });

  test("noto‘g‘ri kod: topilmadi sahifasi", async ({ page }) => {
    await page.goto("/sertifikat/AAAA-BBBB-CCCC");
    await expect(page.getByText(t.common.notFoundTitle)).toBeVisible();
    await expect(page.getByTestId("certificate")).toHaveCount(0);
  });
});

import { expect, test } from "@playwright/test";
import { BACKEND, DEMO, devLogin, makeSampleVideo, signIn } from "./helpers";
import { t } from "../src/lib/uz";

test("video yuklash: bo‘lak yuborish uzilsa avtomatik qayta uriniladi va yuklash tugaydi", async ({ page, context, request }) => {
  test.setTimeout(120_000);
  const teacher = await devLogin(request, DEMO.teacher);
  const headers = { authorization: `Bearer ${teacher.accessToken}` };
  const post = async (path: string, data: object) => {
    const res = await request.post(`${BACKEND}${path}`, { headers, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBeLessThan(300);
    return (await res.json()) as { id: string };
  };
  const course = await post("/courses", { title: `Video bo'lak ${Date.now()}`, description: "Bo'laklab yuklash va uzilishdan keyin davom ettirishni sinash uchun kurs. Kamida 50 belgi.", price: 10_000 });
  const mod = await post(`/courses/${course.id}/modules`, { title: "Modul" });
  await post(`/modules/${mod.id}/lessons`, { title: "Video dars", type: "VIDEO" });

  const { file } = makeSampleVideo();
  await signIn(context, request, DEMO.teacher);

  // Birinchi bo'lak so'rovi tarmoq xatosi bilan uziladi
  let aborted = 0;
  await page.route("**/api/upload/video-session/**", async (route) => {
    if (route.request().method() === "PUT" && aborted === 0) {
      aborted++;
      return route.abort("connectionreset");
    }
    return route.continue();
  });

  await page.goto(`/ustoz/kurslar/${course.id}`);
  const input = page.locator('input[type="file"][accept="video/*"]');
  await expect(async () => {
    await input.setInputFiles(file);
    await expect(page.getByText(t.teacher.videoReady)).toBeVisible({ timeout: 40_000 });
  }).toPass({ timeout: 90_000 });
  expect(aborted).toBe(1); // uzilish haqiqatan bo'lgan
});

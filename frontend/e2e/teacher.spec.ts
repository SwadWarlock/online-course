import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { t } from "../src/lib/uz";
import { BACKEND, DEMO, FRONTEND, adminApi, devLogin, signIn, userId } from "./helpers";

const BIO = "Men 8 yildan beri dasturlash va maʼlumotlar tahlilidan dars beraman.";
const DESCRIPTION = "Bu kursda noldan boshlab amaliy loyihalar orqali Python dasturlash tilini oʻrganasiz va birinchi ishingizni topasiz.";

/** 3 soniyalik haqiqiy video (ffmpeg) */
function makeSampleVideo(): { file: string; bytes: Buffer } {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "kh-e2e-")), "sample.mp4");
  const r = spawnSync("ffmpeg", [
    "-y", "-f", "lavfi", "-i", "testsrc=duration=3:size=640x360:rate=24",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
  ]);
  if (r.status !== 0) throw new Error("ffmpeg ishlamadi: sinov videosi yaratilmadi");
  return { file, bytes: readFileSync(file) };
}

test.describe("Ustozlikka ariza", () => {
  test("yangi oʻquvchi ariza beradi → admin tasdiqlaydi → panel ochiladi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.newcomer);
    await page.goto("/ustoz");
    await expect(page.getByRole("heading", { level: 1, name: t.teacher.becomeTitle })).toBeVisible();

    // qisqa tavsif bilan yuborib boʻlmaydi
    const submit = page.getByRole("button", { name: t.teacher.apply });
    await page.getByLabel(t.teacher.bio).fill("qisqa");
    await expect(submit).toBeDisabled();

    await page.getByLabel(t.teacher.name).fill("Yangi Ustoz");
    await page.getByLabel(t.teacher.bio).fill(BIO);
    await submit.click();
    await expect(page.getByRole("heading", { name: t.teacher.pendingTitle })).toBeVisible();

    // admin tasdiqlaydi (haqiqiy admin API)
    const admin = await adminApi(request);
    const id = await userId(request, DEMO.newcomer);
    expect((await admin.post(`/admin/teachers/${id}/approve`)).status()).toBe(200);

    await page.goto("/ustoz");
    await expect(page).toHaveURL(/\/ustoz\/kurslar$/);
    await expect(page.getByText(t.teacher.noCourses)).toBeVisible();
    await expect(page.getByRole("link", { name: t.nav.teacherPanel })).toBeVisible();
  });

  test("rad etilgan ariza: sabab koʻrinadi va qayta yuborish mumkin", async ({ page, context, request }) => {
    const admin = await adminApi(request);
    const id = await userId(request, DEMO.applicant);
    const reason = "Tajriba haqida batafsilroq yozing";
    expect((await admin.post(`/admin/teachers/${id}/reject`, { reason })).status()).toBe(200);

    await signIn(context, request, DEMO.applicant);
    await page.goto("/ustoz");
    await expect(page.getByText(reason)).toBeVisible();
    await page.getByLabel(t.teacher.bio).fill(`${BIO} Qoʻshimcha: 3 ta kurs yozganman.`);
    await page.getByRole("button", { name: t.teacher.apply }).click();
    await expect(page.getByRole("heading", { name: t.teacher.pendingTitle })).toBeVisible();
  });

  test("oddiy oʻquvchi ustoz sahifalariga kira olmaydi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/ustoz/kurslar");
    await expect(page).toHaveURL(/\/ustoz$/);
    await page.goto("/ustoz/daromad");
    await expect(page).toHaveURL(/\/ustoz$/);
  });
});

test.describe("Ustoz paneli", () => {
  test("kurs yaratish → dastur → video yuklash → koʻrib chiqishga yuborish → admin eʼlon qiladi", async ({ page, context, request }) => {
    test.setTimeout(120_000);
    const { file, bytes } = makeSampleVideo();
    const title = `E2E kursi ${Date.now()}`;
    await signIn(context, request, DEMO.teacher);

    // Yaratish
    await page.goto("/ustoz/kurslar");
    await expect(page.getByText(DEMO.title)).toBeVisible();
    await page.getByRole("link", { name: new RegExp(t.teacher.newCourse) }).click();
    await page.getByLabel(t.teacher.courseTitle).fill(title);
    await page.getByLabel(t.teacher.courseDescription).fill(DESCRIPTION);
    await page.getByLabel(t.teacher.price).fill("120000");
    await page.getByLabel(t.teacher.category).selectOption({ index: 1 });
    await page.getByRole("button", { name: t.teacher.create }).click();
    await expect(page).toHaveURL(/\/ustoz\/kurslar\/[0-9a-f-]{36}$/);
    const courseId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

    // Bo'sh kursni yuborib bo'lmaydi
    const submit = page.getByRole("button", { name: t.teacher.submit });
    await expect(submit).toBeDisabled();

    // Dars formasi: kurs formasidagi "Saqlash" bilan chalkashmasligi uchun aniq tanlanadi
    const lessonForm = () => page.locator("form").filter({ has: page.getByLabel(t.teacher.lessonTitle) });

    // Modul
    await page.getByLabel(t.teacher.moduleName).fill("1-modul: Kirish");
    await page.getByRole("button", { name: new RegExp(t.teacher.addModule) }).click();
    await expect(page.getByRole("heading", { name: "1-modul: Kirish" })).toBeVisible();

    // Matnli dars
    await page.getByRole("button", { name: new RegExp(t.teacher.addLesson) }).click();
    await page.getByLabel(t.teacher.lessonTitle).fill("Matn darsi");
    await page.getByLabel(t.teacher.typeText).check();
    await page.getByLabel(t.teacher.lessonContent).fill("Bu darsning matni.");
    await lessonForm().getByRole("button", { name: t.teacher.save }).click();
    await expect(page.getByText("Matn darsi")).toBeVisible();

    // Video dars (video hali yo'q: yuborib bo'lmaydi)
    await page.getByRole("button", { name: new RegExp(t.teacher.addLesson) }).click();
    await page.getByLabel(t.teacher.lessonTitle).fill("Video darsi");
    await lessonForm().getByRole("button", { name: t.teacher.save }).click();
    await expect(page.getByText("Video darsi")).toBeVisible();
    await expect(page.getByText(t.teacher.videoNone)).toBeVisible();
    await expect(submit).toBeDisabled();

    // Tartiblash: matnli dars pastga
    const titles = () => page.getByTestId("lesson-title").allTextContents();
    expect(await titles()).toEqual(["Matn darsi", "Video darsi"]);
    await page.locator("li").filter({ hasText: "Matn darsi" }).getByRole("button", { name: t.teacher.moveDown }).click();
    await expect.poll(titles).toEqual(["Video darsi", "Matn darsi"]);

    // Video emas faylni BFF/backend rad etadi (kurs holati buzilmaydi)
    const lessonId = await (async () => {
      const tokens = await devLogin(request, DEMO.teacher);
      const res = await request.get(`${BACKEND}/courses/${courseId}`, { headers: { authorization: `Bearer ${tokens.accessToken}` } });
      const course = (await res.json()) as { modules: { lessons: { id: string; type: string }[] }[] };
      return course.modules[0]!.lessons.find((l) => l.type === "VIDEO")!.id;
    })();
    const bad = await context.request.put(`${FRONTEND}/api/upload/lesson-video/${lessonId}`, {
      headers: { origin: FRONTEND, "content-type": "application/octet-stream" },
      data: Buffer.from("bu video emas"),
    });
    expect(bad.status()).toBe(400);
    // Origin bo'lmasa rad etiladi
    const noOrigin = await context.request.put(`${FRONTEND}/api/upload/lesson-video/${lessonId}`, { data: bytes });
    expect(noOrigin.status()).toBe(403);

    // Haqiqiy video: yuklash va qayta ishlash
    await page.locator('input[type="file"][accept="video/*"]').setInputFiles(file);
    await expect(page.getByText(t.teacher.videoReady)).toBeVisible({ timeout: 60_000 });

    // Nashr: endi yuborish mumkin
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByText(t.teacher.lockedReview)).toBeVisible();
    await expect(page.getByLabel(t.teacher.moduleName)).toHaveCount(0); // tahrirlash yopiq

    // Admin eʼlon qiladi
    const admin = await adminApi(request);
    expect((await admin.post(`/admin/courses/${courseId}/publish`)).status()).toBe(200);
    await page.reload();
    await expect(page.getByText(t.teacher.published)).toBeVisible();
    await page.getByRole("link", { name: new RegExp(t.teacher.viewPublic) }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("120 000").first()).toBeVisible();
  });

  test("admin qaytarsa sabab koʻrinadi va tahrirlash qayta ochiladi", async ({ page, context, request }) => {
    test.setTimeout(90_000);
    const { file } = makeSampleVideo();
    await signIn(context, request, DEMO.teacher);

    // Tayyor kurs: backend API orqali tez yaratamiz, qaytarishni UI'da tekshiramiz
    const tokens = await devLogin(request, DEMO.teacher);
    const h = { authorization: `Bearer ${tokens.accessToken}` };
    const course = (await (await request.post(`${BACKEND}/courses`, { headers: h, data: { title: "Qaytariladigan kurs", description: DESCRIPTION, price: 50000 } })).json()) as { id: string };
    const mod = (await (await request.post(`${BACKEND}/courses/${course.id}/modules`, { headers: h, data: { title: "Modul" } })).json()) as { id: string };
    await request.post(`${BACKEND}/modules/${mod.id}/lessons`, { headers: h, data: { title: "Matn", type: "TEXT", content: "x" } });
    expect((await request.post(`${BACKEND}/courses/${course.id}/submit`, { headers: h })).status()).toBe(200);

    const admin = await adminApi(request);
    const reason = "Darslar soni juda kam";
    expect((await admin.post(`/admin/courses/${course.id}/reject`, { reason })).status()).toBe(200);

    await page.goto(`/ustoz/kurslar/${course.id}`);
    await expect(page.getByText(`${t.teacher.returned}: ${reason}`)).toBeVisible();
    await expect(page.getByLabel(t.teacher.moduleName)).toBeVisible(); // qayta tahrirlanadi
    expect(file).toBeTruthy();
  });

  test("daromad: koʻrsatkichlar va yechish mumkin boʻlgan summadan koʻp soʻralsa xato", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.teacher);
    await page.goto("/ustoz/daromad");
    await expect(page.getByText(t.teacher.onHold, { exact: true })).toBeVisible();
    await expect(page.getByText(t.teacher.available, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(DEMO.title).first()).toBeVisible(); // demo sotuv

    // Demo sotuv 20 kun oldin boʻlgan (qaytarish davri oʻtgan): 120 000 yechish mumkin. Undan koʻp soʻrab boʻlmaydi.
    await page.getByLabel(t.teacher.payoutAmount).fill("5000000");
    await page.getByLabel(t.teacher.payoutDestination).fill("8600 1234 5678 9012");
    await page.getByRole("button", { name: t.teacher.payoutRequest }).click();
    await expect(page.getByRole("alert").filter({ hasText: /mumkin/ })).toBeVisible();
  });
});

test.describe("BFF xavfsizligi (ustoz)", () => {
  test("ruxsat etilmagan marshrutlar va CSRF", async ({ context, request }) => {
    await signIn(context, request, DEMO.admin);
    // admin marshrutlari BFF orqali ochilmaydi
    const adminList = await context.request.get(`${FRONTEND}/api/t/admin/teachers`);
    expect(adminList.status()).toBe(404);
    const traversal = await context.request.get(`${FRONTEND}/api/t/courses/..%2Fadmin%2Fteachers`);
    expect(traversal.status()).toBe(404);
    // Origin yo'q: o'zgartiruvchi so'rov rad etiladi
    const csrf = await context.request.post(`${FRONTEND}/api/t/teachers/apply`, { data: { bio: BIO } });
    expect(csrf.status()).toBe(403);
    // Tokensiz
    const anon = await request.get(`${FRONTEND}/api/t/courses/mine`);
    expect(anon.status()).toBe(401);
  });

  test("bir ustoz boshqa ustozning kursini ocha olmaydi", async ({ page, context, request }) => {
    // Yangi tasdiqlangan ustoz (1-testdagi) demo ustozning kursini ko'rmaydi
    const tokens = await devLogin(request, DEMO.teacher);
    const mine = (await (await request.get(`${BACKEND}/courses/mine`, { headers: { authorization: `Bearer ${tokens.accessToken}` } })).json()) as { id: string }[];
    await signIn(context, request, DEMO.newcomer);
    const res = await page.goto(`/ustoz/kurslar/${mine[0]!.id}`);
    // newcomer ustoz bo'lgan (1-test) bo'lsa kurs 404, bo'lmasa /ustoz ga yo'naltiriladi: ikkalasida ham kurs ko'rinmaydi
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(DEMO.title) })).toHaveCount(0);
    expect(res?.status()).toBeLessThan(500);
  });
});

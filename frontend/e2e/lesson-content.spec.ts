import { expect, test, type APIRequestContext } from "@playwright/test";
import { BACKEND, DEMO, adminApi, devLogin, fundWallet, receiptPng, signIn } from "./helpers";
import { t } from "../src/lib/uz";

const pdf = () => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from(Math.random().toString(36))]);
// Office fayli (ZIP konteyner). Bu kompyuterdagi sinov Chrome'i PDF/ZIP nomli yuklashlarni bekor qiladi, .docx ni saqlaydi.
const docx = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(Math.random().toString(36))]);

/** Demo ustozning kursi: FILE va QUIZ darslari bilan; `publish` bo'lsa eʼlon qilinadi */
async function courseWithContent(request: APIRequestContext, publish: boolean) {
  const teacher = await devLogin(request, DEMO.teacher);
  const headers = { authorization: `Bearer ${teacher.accessToken}` };
  const post = async (path: string, data: object) => {
    const res = await request.post(`${BACKEND}${path}`, { headers, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBeLessThan(300);
    return (await res.json()) as { id: string; slug: string };
  };
  const title = `Fayl va test ${Math.random().toString(36).slice(2, 7)}`;
  const course = await post("/courses", { title, description: "Fayl va test darslari bilan sinov kursi. Tavsif kamida 50 belgidan iborat bo'lishi kerak.", price: 10_000 });
  const mod = await post(`/courses/${course.id}/modules`, { title: "Modul" });
  const file = await post(`/modules/${mod.id}/lessons`, { title: "Konspekt", type: "FILE" });
  const quiz = await post(`/modules/${mod.id}/lessons`, { title: "Yakuniy test", type: "QUIZ" });
  const body = docx();
  if (publish) {
    const up = await request.put(`${BACKEND}/lessons/${file.id}/file?name=${encodeURIComponent("Konspekt.docx")}`, { headers: { ...headers, "content-type": "application/octet-stream" }, data: body });
    expect(up.status(), await up.text()).toBe(200);
    const q = await request.put(`${BACKEND}/lessons/${quiz.id}/quiz`, {
      headers,
      data: {
        passPercent: 100,
        questions: [
          { text: "2 + 2 nechiga teng?", options: [{ text: "3" }, { text: "4" }], correctIndex: 1 },
          { text: "Poytaxt qaysi?", options: [{ text: "Toshkent" }, { text: "Samarqand" }], correctIndex: 0 },
        ],
      },
    });
    expect(q.status(), await q.text()).toBe(200);
    await post(`/courses/${course.id}/submit`, {});
    expect(((await (await adminApi(request)).post(`/admin/courses/${course.id}/publish`)).status())).toBeLessThan(300);
  }
  return { id: course.id, slug: course.slug, title, fileId: file.id, quizId: quiz.id, body };
}

test.describe("Fayl va test darslari", () => {
  test("ustoz paneli: fayl yuklaydi va test tuzadi (haqiqiy interfeys orqali)", async ({ page, context, request }) => {
    const c = await courseWithContent(request, false);
    await signIn(context, request, DEMO.teacher);
    await page.goto(`/ustoz/kurslar/${c.id}`);

    await expect(page.getByTestId("lesson-file-status")).toHaveText(t.teacher.fileNone);
    await expect(async () => {
      await page.getByLabel(t.teacher.fileUpload).setInputFiles({ name: "Konspekt.pdf", mimeType: "application/pdf", buffer: pdf() });
      await expect(page.getByTestId("lesson-file-status")).toContainText("Konspekt.pdf", { timeout: 4000 });
    }).toPass({ timeout: 30_000 });

    // Noto'g'ri fayl: nomi PDF, mazmuni PNG — backend rad etadi
    await page.getByLabel(t.teacher.fileUpload).setInputFiles({ name: "soxta.pdf", mimeType: "application/pdf", buffer: receiptPng() });
    await expect(page.getByRole("alert").filter({ hasText: /Ruxsat etilgan fayllar/ })).toBeVisible();

    // Test tuzish
    await page.getByRole("button", { name: t.teacher.quizCreate }).click();
    await page.getByLabel(`${t.teacher.quizQuestion} 1`).fill("Python qaysi tur til?");
    await page.getByLabel(`${t.teacher.quizOption} 1`).fill("Dasturlash tili");
    await page.getByLabel(`${t.teacher.quizOption} 2`).fill("Hayvon");
    await page.getByRole("button", { name: t.teacher.quizSave }).click();
    await expect(page.getByText(t.teacher.quizSaved)).toBeVisible();
    await page.getByRole("button", { name: t.teacher.cancel }).click();
    await expect(page.getByTestId("lesson-quiz-status")).toContainText(t.teacher.typeQuiz);

    // Savolga variant yo'q bo'lsa saqlanmaydi
    await page.getByRole("button", { name: t.teacher.quizEdit }).click();
    await page.getByLabel(`${t.teacher.quizOption} 1`).fill("");
    await page.getByRole("button", { name: t.teacher.quizSave }).click();
    await expect(page.getByRole("alert").filter({ hasText: /S/ })).toBeVisible();
  });

  test("o‘quvchi: faylni yuklab oladi, testni topshiradi (avval xato, keyin to‘g‘ri) va kurs tugaydi", async ({ page, context, request }) => {
    const c = await courseWithContent(request, true);
    await fundWallet(request, DEMO.newcomer, 10_000);
    await signIn(context, request, DEMO.newcomer);
    await page.goto(`/kurslar/${c.slug}`);
    await page.getByRole("button", { name: t.course.buy }).click();
    await expect(page).toHaveURL(/\/o-qish\//, { timeout: 20_000 });

    // FILE darsi: yuklab olish
    await page.goto(`/o-qish/${c.id}?dars=${c.fileId}`);
    await expect(page.getByTestId("file-name")).toHaveText("Konspekt.docx");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: new RegExp(t.fileLesson.download) }).click()]);
    expect(download.suggestedFilename()).toBe("Konspekt.docx");
    const path = await download.path();
    expect((await import("node:fs")).readFileSync(path!).equals(c.body)).toBe(true);
    await page.getByRole("button", { name: t.learn.markDone }).click();
    await expect(page.getByText(t.learn.done).first()).toBeVisible();

    // QUIZ darsi: avval xato
    await page.goto(`/o-qish/${c.id}?dars=${c.quizId}`);
    const submit = page.getByRole("button", { name: t.quiz.submit });
    const pick = (question: string, option: string) => page.getByRole("listitem").filter({ hasText: question }).getByLabel(option, { exact: true }).check();
    await expect(async () => {
      await pick("2 + 2", "3");
      await pick("Poytaxt", "Samarqand");
      await expect(submit).toBeEnabled({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await submit.click();
    await expect(page.getByText(t.quiz.failed)).toBeVisible();
    await expect(page.getByTestId("quiz-score")).toHaveText("0%");

    // Qayta urinish: to'g'ri
    await page.getByRole("button", { name: t.quiz.retry }).click();
    await pick("2 + 2", "4");
    await pick("Poytaxt", "Toshkent");
    await page.getByRole("button", { name: t.quiz.submit }).click();
    await expect(page.getByText(t.quiz.passed)).toBeVisible();
    await expect(page.getByTestId("quiz-score")).toHaveText("100%");

    // Kurs tugadi (ikkala dars ✓)
    await page.goto("/kabinet");
    await expect(page.getByText(t.cabinet.completed).first()).toBeVisible();
  });

  test("yozilmagan foydalanuvchi faylni ololmaydi; to‘g‘ri javoblar sahifa manbasida yo‘q", async ({ page, context, request }) => {
    const c = await courseWithContent(request, true);
    const anon = await request.get(`/api/lesson-file/${c.fileId}`);
    expect(anon.status()).toBe(401);

    await signIn(context, request, DEMO.applicant);
    const res = await page.request.get(`/api/lesson-file/${c.fileId}`);
    expect(res.status()).toBe(403);

    // Test javoblarini yuboradigan BFF ham yozilishni talab qiladi
    const attempt = await page.request.post(`/api/quiz/${c.quizId}`, { data: { answers: [] }, headers: { origin: "http://localhost:3001" } });
    expect(attempt.status()).toBeGreaterThanOrEqual(400);
  });
});

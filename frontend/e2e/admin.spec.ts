import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { t } from "../src/lib/uz";
import { BACKEND, DEMO, FRONTEND, devLogin, signIn } from "./helpers";

const PHONES = { applicantB: "+998901000006", applicantC: "+998901000007" };
const DESCRIPTION = "Bu kursda noldan boshlab amaliy loyihalar orqali Python dasturlash tilini oʻrganasiz va birinchi ishingizni topasiz.";

/** Foydalanuvchi sifatida backend so'rovlari (tokenli) */
async function as(request: APIRequestContext, phone: string) {
  const tokens = await devLogin(request, phone);
  const headers = { authorization: `Bearer ${tokens.accessToken}` };
  return {
    get: (p: string) => request.get(`${BACKEND}${p}`, { headers }),
    post: (p: string, data: object = {}) => request.post(`${BACKEND}${p}`, { headers, data }),
  };
}

/** Brauzerning confirm() oynasini qabul qiladi */
const acceptNextDialog = (page: Page) => page.once("dialog", (d) => void d.accept());

/** Qator (li) ichida ro'yxat elementini topadi */
const row = (page: Page, text: string | RegExp) => page.locator("li").filter({ hasText: text });

test.describe("Kirish huquqi", () => {
  test("mehmon kirishga yoʻnaltiriladi, oddiy foydalanuvchi va ustoz uchun sahifa mavjud emas", async ({ page, context, request }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/kirish\?next=%2Fadmin/);

    for (const phone of [DEMO.student, DEMO.teacher]) {
      await context.clearCookies();
      await signIn(context, request, phone);
      await page.goto("/admin/ustozlar");
      await expect(page.getByText(t.common.notFoundTitle)).toBeVisible();
      await expect(page.getByRole("heading", { name: t.admin.nav.teachers })).toHaveCount(0);
    }
  });

  test("BFF: admin proksisi faqat ruxsat etilgan POST amallarni oʻtkazadi", async ({ context, request }) => {
    await signIn(context, request, DEMO.student);
    const id = "00000000-0000-4000-8000-000000000000";
    const post = (path: string, headers: Record<string, string> = { origin: FRONTEND }) =>
      context.request.post(`${FRONTEND}/api/a${path}`, { headers, data: {} });

    expect((await post(`/teachers/${id}/approve`)).status()).toBe(403); // oddiy foydalanuvchi: backend rad etadi
    expect((await post(`/users/${id}/block`)).status()).toBe(404); // ro'yxatda yo'q
    expect((await post(`/teachers/..%2F..%2Fme/approve`)).status()).toBe(404); // yo'l bosib o'tish
    expect((await post(`/teachers/${id}/approve`, {})).status()).toBe(403); // Origin yo'q (CSRF)
    expect((await context.request.get(`${FRONTEND}/api/a/teachers/${id}/approve`)).status()).toBe(405); // GET yo'q
    expect((await request.post(`${FRONTEND}/api/a/categories`, { headers: { origin: FRONTEND }, data: {} })).status()).toBe(401);
  });
});

test.describe("Admin paneli", () => {
  test("boshqaruv: kutilayotgan ishlar", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: t.admin.panel })).toBeVisible();
    const card = page.getByRole("link", { name: new RegExp(t.admin.pendingTeachers) });
    await expect(card).toBeVisible();
    await expect(card).toContainText(/[1-9]/); // seed: 3 ta kutilayotgan ariza
    await expect(page.getByRole("link", { name: t.admin.nav.orders })).toBeVisible();
  });

  test("ustoz arizasi: tasdiqlash va rad etish (sabab bilan)", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/ustozlar");

    // Tasdiqlash
    const b = row(page, PHONES.applicantB);
    await expect(b).toBeVisible();
    acceptNextDialog(page);
    await b.getByRole("button", { name: t.admin.approve }).click();
    await expect(row(page, PHONES.applicantB)).toHaveCount(0);

    // Rad etish
    const c = row(page, PHONES.applicantC);
    await c.getByRole("button", { name: t.admin.reject }).click();
    await c.getByLabel(t.admin.reason).fill("Tajriba haqida batafsilroq yozing");
    await c.getByRole("button", { name: t.admin.reject }).click();
    await expect(row(page, PHONES.applicantC)).toHaveCount(0);

    // Filtrlar: tasdiqlanganlar va rad etilganlar roʻyxatida koʻrinadi
    await page.getByRole("tab", { name: t.admin.teacherStatuses.APPROVED }).click();
    await expect(row(page, PHONES.applicantB)).toBeVisible();
    await page.getByRole("tab", { name: t.admin.teacherStatuses.REJECTED }).click();
    await expect(row(page, PHONES.applicantC)).toBeVisible();

    // Natija foydalanuvchi tomonida
    await context.clearCookies();
    await signIn(context, request, PHONES.applicantB);
    await page.goto("/ustoz");
    await expect(page).toHaveURL(/\/ustoz\/kurslar$/);
    await context.clearCookies();
    await signIn(context, request, PHONES.applicantC);
    await page.goto("/ustoz");
    await expect(page.getByText("Tajriba haqida batafsilroq yozing")).toBeVisible();
  });

  test("kurs: mazmunini koʻrish, sabab bilan qaytarish, qayta yuborilgach eʼlon qilish", async ({ page, context, request }) => {
    const title = `Admin sinovi ${Date.now()}`;
    const teacher = await as(request, DEMO.teacher);
    const course = (await (await teacher.post("/courses", { title, description: DESCRIPTION, price: 80000 })).json()) as { id: string };
    const mod = (await (await teacher.post(`/courses/${course.id}/modules`, { title: "Modul" })).json()) as { id: string };
    await teacher.post(`/modules/${mod.id}/lessons`, { title: "Matnli dars", type: "TEXT", content: "Admin koʻradigan dars matni." });
    expect((await teacher.post(`/courses/${course.id}/submit`)).status()).toBe(200);

    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/kurslar");
    const r = row(page, title);
    await expect(r).toBeVisible();

    // Mazmunini koʻrish: admin darsni koʻradi, lekin oʻquvchi tugmalari yoʻq
    await r.getByRole("link", { name: t.admin.review }).click();
    await expect(page.getByText("Admin koʻradigan dars matni.")).toBeVisible();
    await expect(page.getByRole("button", { name: t.learn.markDone })).toHaveCount(0);

    // Sabab bilan qaytarish
    await page.goto("/admin/kurslar");
    const r2 = row(page, title);
    await r2.getByRole("button", { name: t.admin.returnCourse }).click();
    await r2.getByLabel(t.admin.reason).fill("Darslar soni juda kam");
    await r2.getByRole("button", { name: t.admin.returnCourse }).click();
    await expect(row(page, title)).toHaveCount(0);
    const back = (await (await teacher.get(`/courses/${course.id}`)).json()) as { status: string; rejectionReason: string };
    expect(back).toMatchObject({ status: "DRAFT", rejectionReason: "Darslar soni juda kam" });

    // Ustoz tuzatib qayta yuboradi, admin eʼlon qiladi
    expect((await teacher.post(`/courses/${course.id}/submit`)).status()).toBe(200);
    await page.reload();
    const r3 = row(page, title);
    await expect(r3).toBeVisible();
    acceptNextDialog(page);
    await r3.getByRole("button", { name: t.admin.publish }).click();
    await expect(row(page, title)).toHaveCount(0);

    await page.goto(`/kurslar?q=${encodeURIComponent(title)}`);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  });

  test("pul yechish: rad etish, keyin qayta soʻrab toʻlandi deb belgilash", async ({ page, context, request }) => {
    const teacher = await as(request, DEMO.teacher);
    const dest = "8600 1111 2222 3333";
    const first = await teacher.post("/payouts", { amount: 100000, destination: dest });
    expect(first.status(), "demo ustozda yechish mumkin bo'lgan summa bo'lishi kerak (dev:seed)").toBe(201);

    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/yechishlar");
    let r = row(page, dest);
    await expect(r).toBeVisible();
    await expect(r).toContainText("100 000");

    // Rad etish: summa ozod boʻladi
    await r.getByRole("button", { name: t.admin.reject }).click();
    await r.getByLabel(t.admin.reason).fill("Karta raqami notoʻgʻri");
    await r.getByRole("button", { name: t.admin.reject }).click();
    await expect(row(page, dest)).toHaveCount(0);

    const second = await teacher.post("/payouts", { amount: 100000, destination: dest });
    expect(second.status()).toBe(201);

    // Toʻlandi deb belgilash
    await page.reload();
    r = row(page, dest);
    await expect(r).toBeVisible();
    await r.getByLabel(t.admin.externalRef).fill("BANK-E2E-1");
    acceptNextDialog(page);
    await r.getByRole("button", { name: t.admin.markPaid }).click();
    await expect(row(page, dest)).toHaveCount(0);

    await page.getByRole("tab", { name: t.admin.payoutStatuses.PAID }).click();
    await expect(row(page, "BANK-E2E-1")).toBeVisible();

    // Ustoz tomonida: tarixda ikkala holat
    await context.clearCookies();
    await signIn(context, request, DEMO.teacher);
    await page.goto("/ustoz/daromad");
    await expect(page.getByText(t.teacher.payoutStatuses.PAID)).toBeVisible();
    await expect(page.getByText(t.teacher.payoutStatuses.REJECTED)).toBeVisible();
  });

  test("buyurtma: pulni qaytarish oʻquvchining kirishini yopadi", async ({ page, context, request }) => {
    const courses = (await (await request.get(`${BACKEND}/catalog/courses?q=Demo`)).json()) as { items: { id: string }[] };
    const courseId = courses.items[0]!.id;
    const buyer = await as(request, DEMO.newcomer);
    const order = (await (await buyer.post("/orders", { courseId, provider: "MOCK" })).json()) as { id: string };
    expect((await buyer.post(`/payments/mock/${order.id}/pay`)).status()).toBe(200);
    expect(((await (await buyer.get("/my/courses")).json()) as unknown[]).length).toBe(1);

    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/buyurtmalar");
    const r = row(page, DEMO.newcomer);
    await expect(r).toBeVisible();
    await expect(r).toContainText("150 000");
    acceptNextDialog(page);
    await r.getByRole("button", { name: t.admin.refund }).click();
    await expect(row(page, DEMO.newcomer)).toHaveCount(0);

    expect(((await (await buyer.get("/my/courses")).json()) as unknown[]).length).toBe(0);
    await page.getByRole("tab", { name: t.admin.orderStatuses.REFUNDED }).click();
    await expect(row(page, DEMO.newcomer)).toBeVisible();
  });

  test("yoʻnalish qoʻshish: slug nomdan taklif qilinadi va katalogda koʻrinadi", async ({ page, context, request }) => {
    const stamp = String(Date.now());
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/yonalishlar");
    await page.getByLabel(t.admin.categoryName).fill(`E2E testi ${stamp}`);
    await expect(page.getByLabel(t.admin.categorySlug)).toHaveValue(`e2e-testi-${stamp}`);
    await page.getByRole("button", { name: t.admin.addCategory }).click();
    await expect(page.getByText(`e2e-testi-${stamp}`).first()).toBeVisible();

    // Takroriy slug backend tomonidan rad etiladi va xabar koʻrsatiladi
    await page.getByLabel(t.admin.categoryName).fill(`E2E testi ${stamp}`);
    await page.getByRole("button", { name: t.admin.addCategory }).click();
    await expect(page.getByRole("alert").filter({ hasText: /slug/i })).toBeVisible();
  });
});

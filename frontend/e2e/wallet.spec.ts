import { expect, test, type Page } from "@playwright/test";
import { t } from "../src/lib/uz";
import { BACKEND, DEMO, FRONTEND, devLogin, receiptPng, signIn } from "./helpers";

/** Qator (li) ichida ro'yxat elementini topadi */
const row = (page: Page, text: string | RegExp) => page.locator("li").filter({ hasText: text });
const acceptNextDialog = (page: Page) => page.once("dialog", (d) => void d.accept());

/** Chek rasmini formaga yuklab, yuboradi */
async function sendReceipt(page: Page, amount: string, note?: string) {
  await page.getByLabel(t.wallet.amount).fill(amount);
  if (note) await page.getByLabel(t.wallet.note).fill(note);
  await page.locator('input[type="file"]').setInputFiles({ name: "chek.png", mimeType: "image/png", buffer: receiptPng() });
  await page.getByRole("button", { name: t.wallet.send }).click();
  await expect(page.getByRole("status")).toContainText(t.wallet.sent);
}

test.describe.serial("Karta orqali hisobni toʻldirish", () => {
  test("rekvizitlar, chek yuborish, admin tasdig'i va balansdan kurs sotib olish", async ({ page, context, request }) => {
    test.setTimeout(90_000);
    await signIn(context, request, DEMO.wallet);
    await page.goto("/hamyon");
    await expect(page.getByRole("heading", { level: 1, name: t.wallet.title })).toBeVisible();
    await expect(page.getByTestId("card-number")).toHaveText(/\d{4} \d{4} \d{4} \d{4}/);
    await expect(page.getByTestId("wallet-balance")).toHaveText("0 soʻm");

    // Notoʻgʻri fayl brauzerning oʻzida rad etiladi
    // (sahifa to'liq "jonlanguncha" tanlov qayta uriniladi)
    await expect(async () => {
      await page.locator('input[type="file"]').setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("matn") });
      await expect(page.getByRole("alert").filter({ hasText: t.wallet.notImage })).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });

    // Chek yuborish
    await sendReceipt(page, "150000", "Uzcard orqali");
    await expect(row(page, t.wallet.statuses.PENDING)).toBeVisible();
    await expect(page.getByTestId("wallet-balance")).toHaveText("0 soʻm"); // tasdiqlanguncha tushmaydi

    // Admin chekni koʻradi va tasdiqlaydi
    await context.clearCookies();
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/tolovlar");
    const r = row(page, DEMO.wallet);
    await expect(r).toBeVisible();
    await expect(r).toContainText("150 000");
    await expect(r).toContainText("Uzcard orqali");
    const img = r.locator("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true); // chek rasmi ochiladi
    acceptNextDialog(page);
    await r.getByRole("button", { name: t.admin.approveTopUp }).click();
    await expect(row(page, DEMO.wallet)).toHaveCount(0);

    // Foydalanuvchi: summa hisobga tushdi
    await context.clearCookies();
    await signIn(context, request, DEMO.wallet);
    await page.goto("/hamyon");
    await expect(page.getByTestId("wallet-balance")).toHaveText("150 000 soʻm");
    await expect(row(page, t.wallet.statuses.APPROVED)).toBeVisible();

    // Balansdan kurs sotib olish (kurs narxi 150 000)
    await page.goto(`/kurslar/${DEMO.slug}`);
    await page.getByRole("button", { name: new RegExp(`^${t.course.buy}`) }).click();
    await expect(page).toHaveURL(/\/o-qish\//, { timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: DEMO.title })).toBeVisible();
    await page.goto("/hamyon");
    await expect(page.getByTestId("wallet-balance")).toHaveText("0 soʻm");
  });

  test("admin pulni qaytarsa, summa hamyonga qaytadi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/buyurtmalar");
    const r = row(page, DEMO.wallet);
    await expect(r).toBeVisible();
    await expect(r).toContainText("BALANCE");
    acceptNextDialog(page);
    await r.getByRole("button", { name: t.admin.refund }).click();
    await expect(row(page, DEMO.wallet)).toHaveCount(0);

    await context.clearCookies();
    await signIn(context, request, DEMO.wallet);
    await page.goto("/hamyon");
    await expect(page.getByTestId("wallet-balance")).toHaveText("150 000 soʻm");
  });

  test("rad etilgan chek: sabab koʻrinadi, balans oʻzgarmaydi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.wallet);
    await page.goto("/hamyon");
    await sendReceipt(page, "50000");

    await context.clearCookies();
    await signIn(context, request, DEMO.admin);
    await page.goto("/admin/tolovlar");
    const r = row(page, DEMO.wallet);
    await expect(r).toBeVisible();
    await r.getByRole("button", { name: t.admin.reject }).click();
    await r.getByLabel(t.admin.reason).fill("Chekdagi summa mos kelmadi");
    await r.getByRole("button", { name: t.admin.reject }).click();
    await expect(row(page, DEMO.wallet)).toHaveCount(0);

    await context.clearCookies();
    await signIn(context, request, DEMO.wallet);
    await page.goto("/hamyon");
    await expect(page.getByText("Chekdagi summa mos kelmadi")).toBeVisible();
    await expect(row(page, t.wallet.statuses.REJECTED)).toBeVisible();
    await expect(page.getByTestId("wallet-balance")).toHaveText("150 000 soʻm");
  });
});

test.describe("Mablagʻ yetmaganda va xavfsizlik", () => {
  test("balans yetmasa kurs sahifasi hisobni toʻldirishga yoʻnaltiradi (yetmayotgan summa bilan)", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.newcomer);
    await page.goto(`/kurslar/${DEMO.slug}`);
    await expect(page.getByText(t.wallet.insufficient)).toBeVisible();
    await page.getByRole("link", { name: t.wallet.topUpAndBuy }).click();
    await expect(page).toHaveURL(/\/hamyon\?need=150000/);
    await expect(page.getByText(t.wallet.need)).toBeVisible();
    await expect(page.getByLabel(t.wallet.amount)).toHaveValue("150000");
    await expect(page.getByRole("link", { name: new RegExp(t.wallet.backToCourse) })).toBeVisible();
  });

  test("chek rasmi faqat egasi va adminga ochiq", async ({ context, request }) => {
    // Egasi chek yuboradi (API)
    const tokens = await devLogin(request, DEMO.wallet);
    const res = await request.post(`${BACKEND}/wallet/topups?amount=20000`, {
      headers: { authorization: `Bearer ${tokens.accessToken}`, "content-type": "image/png" },
      data: receiptPng(),
    });
    expect(res.status()).toBe(201);
    const { id } = (await res.json()) as { id: string };

    // Begona foydalanuvchi
    await signIn(context, request, DEMO.student);
    expect((await context.request.get(`${FRONTEND}/api/receipt/${id}`)).status()).toBe(404);
    // Tokensiz
    expect((await request.get(`${FRONTEND}/api/receipt/${id}`)).status()).toBe(401);
    // Egasi: rasm va xavfsizlik sarlavhalari
    await context.clearCookies();
    await signIn(context, request, DEMO.wallet);
    const own = await context.request.get(`${FRONTEND}/api/receipt/${id}`);
    expect(own.status()).toBe(200);
    expect(own.headers()["content-type"]).toBe("image/png");
    expect(own.headers()["x-content-type-options"]).toBe("nosniff");
    expect(own.headers()["cache-control"]).toMatch(/no-store/);
    // Rasm bo'lmagan fayl BFF orqali ham rad etiladi, Origin siz ham
    const notImage = await context.request.post(`${FRONTEND}/api/upload/receipt?amount=20000`, {
      headers: { origin: FRONTEND, "content-type": "image/png" },
      data: Buffer.from("<html><script>alert(1)</script></html>"),
    });
    expect(notImage.status()).toBe(400);
    const noOrigin = await context.request.post(`${FRONTEND}/api/upload/receipt?amount=20000`, { data: receiptPng() });
    expect(noOrigin.status()).toBe(403);
  });
});

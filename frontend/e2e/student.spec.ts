import { expect, test } from "@playwright/test";
import { BACKEND, DEMO, FRONTEND, devLogin, fundWallet, signIn } from "./helpers";

test.describe("Ommaviy sahifalar (mehmon)", () => {
  test("bosh sahifa va katalog kurslarni koʻrsatadi", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ustozlar bilan");
    // Bosh sahifada eng yangi kurslar chiqadi (boshqa testlar ham kurs e'lon qiladi), shuning uchun aynan demo kurs shart emas
    await expect(page.locator('a[href^="/kurslar/"]').first()).toBeVisible();

    await page.goto("/kurslar?q=python");
    await expect(page.getByRole("link", { name: new RegExp(DEMO.title) })).toBeVisible();
    await page.goto("/kurslar?q=mavjud-emas-xyz");
    await expect(page.getByText("Hech narsa topilmadi")).toBeVisible();
  });

  test("kurs sahifasi: dastur, narx, bepul dars va kirish talabi", async ({ page }) => {
    await page.goto(`/kurslar/${DEMO.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DEMO.title);
    await expect(page.getByText("150 000 soʻm").first()).toBeVisible();
    await expect(page.getByText("Kurs dasturi")).toBeVisible();
    await expect(page.getByText("Python nima?")).toBeVisible();
    await expect(page.getByText("Bepul", { exact: true }).first()).toBeVisible();
    // mehmon: bepul darsni koʻrish va sotib olish uchun kirish kerak
    await expect(page.getByRole("link", { name: /bepul darsni koʻrish uchun/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sotib olish uchun kiring" })).toBeVisible();
  });

  test("mavjud boʻlmagan kurs: 'topilmadi' sahifasi va qidiruvdan yashiriladi", async ({ page }) => {
    await page.goto("/kurslar/yoq-kurs-xyz");
    await expect(page.getByText("Sahifa topilmadi")).toBeVisible();
    // Oqim rejimida holat kodi 200 bo'lib qoladi; Next sahifani indekslashdan chiqaradi
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });

  test("himoyalangan sahifa kirishga yoʻnaltiradi; forma tekshiruvi", async ({ page }) => {
    await page.goto("/kabinet");
    await expect(page).toHaveURL(/\/kirish\?next=%2Fkabinet/);
    await page.getByRole("button", { name: "Kod olish" }).click();
    await expect(page.getByText("Telefon raqamini toʻliq kiriting")).toBeVisible();
  });
});

test.describe("Kirgan oʻquvchi", () => {
  test("kabinet: sotib olingan kurs va progress", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    await expect(page.getByRole("heading", { name: DEMO.title })).toBeVisible();
    await expect(page.getByRole("progressbar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Davom etish" })).toBeVisible();
    // sarlavhada foydalanuvchi menyusi
    await expect(page.getByRole("button", { name: "Chiqish" })).toBeVisible();
  });

  test("pullik video darsi ijro etiladi (shifrlangan HLS) va progress saqlanadi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    await page.getByRole("link", { name: "Davom etish" }).click();
    await expect(page).toHaveURL(/\/o-qish\/[0-9a-f-]+\?dars=/);

    // seed'da dars nomi "O‘zgaruvchilar" (turli apostrof): faqat qolgan qismi bilan qidiramiz
    await page.getByRole("link", { name: /^O.zgaruvchilar \(pullik\)/ }).click();
    const video = page.locator("video");
    await expect(video).toBeVisible();

    // hls.js shifrlangan segmentlarni oladi va ijro boshlanadi
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(1.5);
    expect(await video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);

    // pauza: koʻrilgan joy serverga yoziladi
    const saved = page.waitForResponse((r) => r.url().includes("/api/progress/") && r.request().method() === "PUT");
    await video.evaluate((v: HTMLVideoElement) => v.pause());
    expect((await saved).status()).toBe(200);
  });

  test("video 90% ko'rilganda dars tugatilgan hisoblanadi", async ({ page, context, request }) => {
    const t = await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    await page.getByRole("link", { name: "Davom etish" }).click();
    await page.getByRole("link", { name: /^Birinchi dastur/ }).click();
    const video = page.locator("video");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);

    // oxiriga yaqin joyga oʻtib, ijro etib tugatamiz
    await video.evaluate((v: HTMLVideoElement) => {
      v.currentTime = Math.max(0, v.duration - 1.5);
      return v.play();
    });
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.ended), { timeout: 30_000 }).toBe(true);

    await expect(page.getByRole("link", { name: /^Birinchi dastur/ }).getByText("✓")).toBeVisible({ timeout: 20_000 });
    const mine = await request.get(`${BACKEND}/my/courses`, { headers: { authorization: `Bearer ${t.accessToken}` } });
    expect((await mine.json())[0].progress.completedLessons).toBeGreaterThanOrEqual(1);
  });

  test("matnli darsni tugatilgan deb belgilash", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    await page.getByRole("link", { name: "Davom etish" }).click();
    await page.getByRole("link", { name: /^Amaliy mashq/ }).click();
    await expect(page.getByText("Mashq:")).toBeVisible();
    const done = page.getByText("✓ Tugatildi");
    if (!(await done.isVisible())) {
      await page.getByRole("button", { name: "Darsni tugatdim" }).click();
    }
    await expect(page.getByText("✓ Tugatildi")).toBeVisible();
  });

  test("bepul koʻrish: kirgan, lekin sotib olmagan foydalanuvchi videoni koʻradi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.applicant);
    await page.goto(`/kurslar/${DEMO.slug}`);
    const video = page.locator("video");
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  });

  test("hamyondagi balansdan sotib olish → kursga oʻtadi", async ({ page, context, request }) => {
    await fundWallet(request, DEMO.applicant, 150_000); // hisob karta orqali toʻldirilgan (chek tasdiqlangan)
    await signIn(context, request, DEMO.applicant);
    await page.goto(`/kurslar/${DEMO.slug}`);
    const open = page.getByRole("link", { name: "Kursni ochish" });
    const buy = page.getByRole("button", { name: /^Sotib olish/ });
    // Foydalanuvchiga bogʻliq qism oqim bilan keladi: ikkalasidan biri koʻrinishini kutamiz
    await expect(open.or(buy)).toBeVisible();
    if (await buy.isVisible()) {
      await buy.click();
      await expect(page).toHaveURL(/\/o-qish\//, { timeout: 20_000 });
    } else {
      await open.click();
      await expect(page).toHaveURL(/\/o-qish\//);
    }
    await expect(page.getByRole("heading", { level: 1, name: DEMO.title })).toBeVisible();
  });

  test("chiqish tizimdan chiqaradi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/");
    await page.getByRole("button", { name: "Chiqish" }).click();
    await expect(page.getByRole("link", { name: "Kirish" })).toBeVisible();
    await page.goto("/kabinet");
    await expect(page).toHaveURL(/\/kirish/);
  });
});

test.describe("Xavfsizlik va sessiya", () => {
  test("BFF: Origin yoʻq yoki begona boʻlsa oʻzgartiruvchi soʻrovlar rad etiladi", async ({ context, request }) => {
    await signIn(context, request, DEMO.student);
    const body = { courseId: "00000000-0000-4000-8000-000000000000" };
    const none = await context.request.post(`${FRONTEND}/api/orders`, { data: body });
    expect(none.status()).toBe(403);
    const foreign = await context.request.post(`${FRONTEND}/api/orders`, { data: body, headers: { origin: "https://evil.example" } });
    expect(foreign.status()).toBe(403);
    const noAuth = await request.put(`${FRONTEND}/api/progress/00000000-0000-4000-8000-000000000000`, {
      data: { watchedSec: 1 },
      headers: { origin: FRONTEND },
    });
    expect([401, 403]).toContain(noAuth.status());
  });

  test("tokenlar JavaScript uchun koʻrinmaydi (httpOnly)", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/kabinet");
    expect(await page.evaluate(() => document.cookie)).not.toContain("kh_");
  });

  test("open redirect: begona manzil bosh yoʻnalishga almashtiriladi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student);
    await page.goto("/kirish?next=//evil.example");
    await expect(page).toHaveURL(`${FRONTEND}/kabinet`);
  });

  test("access token tugagan boʻlsa refresh token bilan jimgina yangilanadi", async ({ page, context, request }) => {
    await signIn(context, request, DEMO.student, { refreshOnly: true });
    await page.goto("/kabinet");
    await expect(page.getByRole("heading", { name: DEMO.title })).toBeVisible();
    const names = (await context.cookies()).map((c) => c.name);
    expect(names).toContain("kh_at");
    // yangilangan sessiya ishlashda davom etadi
    await page.goto("/kabinet");
    await expect(page.getByRole("heading", { name: DEMO.title })).toBeVisible();
  });

  test("parallel soʻrovlar bitta refresh tokenni bahamjihat yangilaydi (sessiya yopilmaydi)", async ({ context, request }) => {
    await signIn(context, request, DEMO.student, { refreshOnly: true });
    const results = await Promise.all(Array.from({ length: 6 }, () => context.request.get(`${FRONTEND}/kabinet`)));
    for (const r of results) {
      expect(r.status()).toBe(200);
      expect(await r.text()).toContain(DEMO.title);
    }
    // sessiya hamon yaroqli (refresh token qayta ishlatilgan deb hisoblanmagan)
    const again = await context.request.get(`${FRONTEND}/kabinet`);
    expect(await again.text()).toContain(DEMO.title);
    const t = await devLogin(request, DEMO.student); // boshqa tokenlar ham ishlaydi
    expect(t.accessToken).toBeTruthy();
  });
});

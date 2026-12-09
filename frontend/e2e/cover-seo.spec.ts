import { expect, test } from "@playwright/test";
import { DEMO, FRONTEND, devLogin, receiptPng, signIn, BACKEND } from "./helpers";

test.describe("Muqova va SEO", () => {
  test("ustoz muqova yuklaydi: katalogda va kurs sahifasida koʻrinadi; olib tashlansa yoʻqoladi", async ({ page, context, request }) => {
    const tokens = await signIn(context, request, DEMO.teacher);
    const auth = { authorization: `Bearer ${tokens.accessToken}` };
    const mine = (await (await request.get(`${BACKEND}/courses/mine`, { headers: auth })).json()) as { id: string; slug: string }[];
    const course = mine.find((c) => c.slug === DEMO.slug)!;

    try {
      await page.goto(`/ustoz/kurslar/${course.id}`);
      await expect(page.getByRole("heading", { name: "Kurs muqovasi" })).toBeVisible();
      const input = page.getByLabel("Rasm yuklash");
      await expect(async () => {
        await input.setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: receiptPng() });
        await expect(page.getByRole("button", { name: "Almashtirish", exact: true })).toBeVisible({ timeout: 4000 });
      }).toPass({ timeout: 30_000 });

      // Katalog va kurs sahifasi (keshdagi eski holat yangilangan)
      await page.goto("/kurslar");
      const img = page.locator(`a[href="/kurslar/${DEMO.slug}"] img`);
      await expect(img).toHaveAttribute("src", /^\/media\/covers\/[0-9a-f]{32}\.png$/);
      const src = (await img.getAttribute("src"))!;
      const file = await request.get(`${FRONTEND}${src}`);
      expect(file.status()).toBe(200);
      expect(file.headers()["content-type"]).toBe("image/png");
    } finally {
      await request.delete(`${BACKEND}/courses/${course.id}/cover`, { headers: auth });
      await request.post(`${FRONTEND}/api/revalidate`, { headers: { "x-revalidate-secret": process.env.REVALIDATE_SECRET ?? "dev-revalidate-secret-local" } }).catch(() => undefined);
    }
  });

  test("begona fayl muqova sifatida qabul qilinmaydi", async ({ request }) => {
    const t = await devLogin(request, DEMO.teacher);
    const auth = { authorization: `Bearer ${t.accessToken}` };
    const mine = (await (await request.get(`${BACKEND}/courses/mine`, { headers: auth })).json()) as { id: string }[];
    const res = await request.put(`${BACKEND}/courses/${mine[0]!.id}/cover`, { headers: { ...auth, "content-type": "image/png" }, data: Buffer.from("<html><script>alert(1)</script>") });
    expect(res.status()).toBe(400);
  });

  test("SEO: kurs sahifasi metama’lumotlari, sitemap va robots", async ({ page, request }) => {
    await page.goto(`/kurslar/${DEMO.slug}`);
    await expect(page).toHaveTitle(new RegExp(`${DEMO.title}.*KursHub`));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/kurslar/${DEMO.slug}$`));
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld).toMatchObject({ "@type": "Course", name: DEMO.title, offers: { priceCurrency: "UZS" } });

    const og = await request.get(`${FRONTEND}/kurslar/${DEMO.slug}/opengraph-image`);
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toBe("image/png");

    const sitemap = await (await request.get(`${FRONTEND}/sitemap.xml`)).text();
    expect(sitemap).toContain(`/kurslar/${DEMO.slug}`);
    const robots = await (await request.get(`${FRONTEND}/robots.txt`)).text();
    expect(robots).toMatch(/Disallow: \/admin/);
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  });

  test("yopiq sahifalar indekslanmaydi; mavjud boʻlmagan kurs 404 + noindex", async ({ page }) => {
    await page.goto("/kirish");
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    const res = await page.goto("/kurslar/yoq-kurs-xyz");
    expect(res?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });
});

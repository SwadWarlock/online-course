import { expect, test } from "@playwright/test";
import { DEMO, FRONTEND, adminApi, fundWallet, publishTestCourse, signIn } from "./helpers";
import { t } from "../src/lib/uz";

test.describe("Ustozning oʻz havolasi (?ref=)", () => {
  test("havola orqali kelgan xarid kamaytirilgan komissiya bilan yoziladi; havolasiz xarid esa oddiy komissiya bilan", async ({ page, context, request }) => {
    const a = await publishTestCourse(request); // havola orqali
    const b = await publishTestCourse(request); // havolasiz
    await fundWallet(request, DEMO.newcomer, 20_000);
    await signIn(context, request, DEMO.newcomer);

    // Havolasiz xarid
    await page.goto(`/kurslar/${b.slug}`);
    await page.getByRole("button", { name: t.course.buy }).click();
    await expect(page).toHaveURL(/\/o-qish\//, { timeout: 20_000 });

    // Havola bilan xarid
    const res = await page.goto(`/kurslar/${a.slug}?ref=${a.referralCode}`);
    expect(res?.status()).toBe(200);
    expect((await context.cookies()).some((c) => c.name === "kh_ref" && c.value === a.referralCode)).toBe(true);
    await page.getByRole("button", { name: t.course.buy }).click();
    await expect(page).toHaveURL(/\/o-qish\//, { timeout: 20_000 });

    // Komissiya talabaga koʻrsatilmaydi: admin buyurtmalar roʻyxatidan tekshiramiz
    const admin = await adminApi(request);
    const orders = (await (await admin.get("/admin/orders?limit=100")).json()) as { course: string; commissionBps: number }[];
    expect(orders.find((o) => o.course === a.title)?.commissionBps).toBe(1000); // Start: 20% → 10%
    expect(orders.find((o) => o.course === b.title)?.commissionBps).toBe(2000);
  });

  test("yaroqsiz ?ref= qiymati cookie qilib saqlanmaydi", async ({ request }) => {
    const res = await request.get(`${FRONTEND}/kurslar?ref=<script>`, { maxRedirects: 0 });
    expect(res.headers()["set-cookie"] ?? "").not.toContain("kh_ref");
  });

  test("ustoz kurs sahifasida oʻz havolasini koʻradi", async ({ page, context, request }) => {
    const c = await publishTestCourse(request);
    await signIn(context, request, DEMO.teacher);
    await page.goto(`/ustoz/kurslar/${c.id}`);
    await expect(page.getByRole("heading", { name: t.teacher.refTitle })).toBeVisible();
    expect(await page.getByLabel(t.teacher.refTitle).inputValue()).toContain(`/kurslar/${c.slug}?ref=${c.referralCode}`);
  });
});

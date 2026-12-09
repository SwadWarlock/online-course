import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { adminApi, requireAdmin } from "@/lib/session";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.dashboard };

export default function AdminDashboard() {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight">{t.admin.panel}</h1>
      <Suspense fallback={<div className="h-32 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Counters />
      </Suspense>
    </div>
  );
}

const LIMIT = 100;

/** Roʻyxat uzunligi: LIMIT ga yetsa "100+" */
async function count(path: string): Promise<number> {
  const res = await adminApi<unknown[]>(`${path}&limit=${LIMIT}`);
  return res.ok ? res.data.length : 0;
}

async function Counters() {
  await requireAdmin("/admin");
  const [topUps, teachers, courses, payouts] = await Promise.all([
    count("/admin/topups?status=PENDING"),
    count("/admin/teachers?status=PENDING"),
    count("/admin/courses?status=IN_REVIEW"),
    count("/admin/payouts?status=REQUESTED"),
  ]);

  const items = [
    { label: t.admin.pendingTopUps, value: topUps, href: "/admin/tolovlar?status=PENDING" },
    { label: t.admin.pendingTeachers, value: teachers, href: "/admin/ustozlar?status=PENDING" },
    { label: t.admin.coursesInReview, value: courses, href: "/admin/kurslar?status=IN_REVIEW" },
    { label: t.admin.payoutsRequested, value: payouts, href: "/admin/yechishlar?status=REQUESTED" },
  ];
  const total = topUps + teachers + courses + payouts;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className={`${card} p-5 transition hover:shadow-md ${i.value > 0 ? "ring-2 ring-brand" : ""}`}>
            <p className="text-sm text-muted">{i.label}</p>
            <p className="mt-1 text-4xl font-black tabular-nums">{i.value >= LIMIT ? `${LIMIT}+` : i.value}</p>
            <p className="mt-2 text-sm font-semibold text-brand">{t.admin.open} →</p>
          </Link>
        ))}
      </div>
      {total === 0 && <p className="text-muted">{t.admin.allClear}</p>}
    </>
  );
}

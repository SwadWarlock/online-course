import type { Metadata } from "next";
import { Suspense } from "react";
import { PayoutForm } from "@/components/teacher/payout-form";
import { formatSom } from "@/lib/format";
import { requireTeacher, teacherApi } from "@/lib/session";
import type { Earnings, PayoutRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.tabEarnings };

export default function EarningsPage() {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight">{t.teacher.tabEarnings}</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className={`${card} p-5 ${accent ? "ring-2 ring-brand" : ""}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

async function Content() {
  await requireTeacher("/ustoz/daromad");
  const [earnRes, payoutRes] = await Promise.all([teacherApi<Earnings>("/teachers/me/earnings"), teacherApi<PayoutRow[]>("/payouts/mine")]);
  if (!earnRes.ok) return <p className="text-muted">{t.common.error}</p>;
  const e = earnRes.data;
  const payouts = payoutRes.ok ? payoutRes.data : [];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t.teacher.available} value={formatSom(e.available)} accent />
        <Stat label={t.teacher.onHold} value={formatSom(e.onHold)} hint={t.teacher.onHoldHint.replace("{days}", String(e.holdDays))} />
        <Stat label={t.teacher.reserved} value={formatSom(e.reserved)} />
        <Stat label={t.teacher.salesCount} value={String(e.salesCount)} hint={`${t.teacher.balance}: ${formatSom(e.balance)}`} />
      </div>

      <PayoutForm available={e.available} minPayout={e.minPayout} />

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">{t.teacher.recentSales}</h2>
        {e.recentSales.length === 0 ? (
          <p className={`${card} p-6 text-center text-muted`}>{t.teacher.noSales}</p>
        ) : (
          <ul className={`${card} divide-y divide-line`}>
            {e.recentSales.map((s) => (
              <li key={s.orderId} className="flex flex-wrap items-center gap-3 p-4">
                <span className="min-w-0 flex-1 font-semibold">{s.course}</span>
                <span className="text-sm text-muted">{s.paidAt ? new Date(s.paidAt).toLocaleDateString("uz-UZ") : ""}</span>
                <span className="text-sm text-muted">{formatSom(s.amount)}</span>
                <span className="font-bold text-good">+{formatSom(s.yourShare)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">{t.teacher.payoutHistory}</h2>
        {payouts.length === 0 ? (
          <p className={`${card} p-6 text-center text-muted`}>{t.teacher.noPayouts}</p>
        ) : (
          <ul className={`${card} divide-y divide-line`}>
            {payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="font-bold tabular-nums">{formatSom(p.amount)}</span>
                <span className="flex-1 text-sm text-muted">
                  {new Date(p.requestedAt).toLocaleDateString("uz-UZ")}
                  {p.externalRef && ` · ${p.externalRef}`}
                  {p.rejectionReason && ` · ${p.rejectionReason}`}
                </span>
                <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">{t.teacher.payoutStatuses[p.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

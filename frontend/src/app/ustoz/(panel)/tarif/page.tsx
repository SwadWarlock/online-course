import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlanBuyButton } from "@/components/teacher/plan-buy-button";
import { api } from "@/lib/api";
import { formatSom } from "@/lib/format";
import { getUser, requireTeacher, teacherApi } from "@/lib/session";
import type { PlanInfo, PlanName, SubscriptionInfo } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.planTitle };

export default function PlanPage() {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight">{t.teacher.planTitle}</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content />
      </Suspense>
    </div>
  );
}

const RANK: Record<PlanName, number> = { START: 0, PRO: 1, BUSINESS: 2 };
const pct = (bps: number) => `${bps / 100}%`;

async function Content() {
  await requireTeacher("/ustoz/tarif");
  const [plansRes, subRes, user] = await Promise.all([api<PlanInfo[]>("/plans"), teacherApi<SubscriptionInfo>("/teachers/me/subscription"), getUser()]);
  if (!plansRes.ok || !subRes.ok) return <p className="text-muted">{t.common.error}</p>;
  const sub = subRes.data;

  return (
    <>
      <p className="max-w-2xl text-muted">{t.teacher.planIntro}</p>
      <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div>
          <p className="text-sm text-muted">{t.teacher.planCurrent}</p>
          <p className="text-2xl font-black" data-testid="current-plan">{t.teacher.planNames[sub.plan]}</p>
          {sub.planUntil && (
            <p className="text-sm text-muted">
              {t.teacher.planUntil}: {new Date(sub.planUntil).toLocaleDateString("uz-UZ")}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="text-sm text-muted">{t.teacher.planBalance}</p>
          <p className="text-2xl font-black tabular-nums" data-testid="plan-balance">{formatSom(user?.balance ?? 0)}</p>
          <Link href="/hamyon?next=/ustoz/tarif" className="text-sm font-semibold text-brand underline">
            {t.teacher.planTopUp}
          </Link>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {plansRes.data.map((p) => {
          const current = p.plan === sub.plan;
          const lower = RANK[p.plan] < RANK[sub.plan];
          return (
            <section key={p.plan} aria-label={t.teacher.planNames[p.plan]} className={`${card} flex flex-col gap-4 p-6 ${current ? "ring-2 ring-brand" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold">{t.teacher.planNames[p.plan]}</h2>
                {current && <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">{t.teacher.planActive}</span>}
              </div>
              <p className="text-3xl font-black tabular-nums">
                {p.monthlyPrice === 0 ? t.teacher.planFree : formatSom(p.monthlyPrice)}
                {p.monthlyPrice > 0 && <span className="ml-1 text-sm font-semibold text-muted">/ oy</span>}
              </p>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted">{t.teacher.planMarketplace}</dt><dd className="font-bold">{pct(p.marketplaceBps)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">{t.teacher.planOwnLink}</dt><dd className="font-bold">{pct(p.teacherLinkBps)}</dd></div>
              </dl>
              <ul className="list-inside list-disc space-y-1 text-sm text-muted">
                {t.teacher.planFeatures[p.plan].map((f) => <li key={f}>{f}</li>)}
              </ul>
              <div className="mt-auto">
                {p.plan === "START" ? null : lower ? (
                  <p className="text-sm text-muted">{t.teacher.planLower}</p>
                ) : (
                  <PlanBuyButton
                    plan={p.plan}
                    label={current ? t.teacher.planExtend : t.teacher.planBuy}
                    confirmText={!current && sub.plan !== "START" ? t.teacher.planUpgradeWarn : undefined}
                  />
                )}
              </div>
            </section>
          );
        })}
      </div>

      {sub.history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-extrabold">{t.teacher.planHistory}</h2>
          <ul className={`${card} divide-y divide-line`}>
            {sub.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-semibold">{t.teacher.planNames[h.plan]}</span>
                <span className="text-muted">
                  {new Date(h.startsAt).toLocaleDateString("uz-UZ")} — {new Date(h.endsAt).toLocaleDateString("uz-UZ")}
                </span>
                <span className="font-bold tabular-nums">{formatSom(h.price)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

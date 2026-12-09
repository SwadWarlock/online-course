import type { Metadata } from "next";
import { Suspense } from "react";
import { ApproveTopUp, ReasonAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { formatSom } from "@/lib/format";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminTopUpRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.topups };

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export default function AdminTopUpsPage(props: PageProps<"/admin/tolovlar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.topups}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/tolovlar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const status = STATUSES.find((s) => s === raw) ?? "PENDING";
  await requireAdmin(`/admin/tolovlar?status=${status}`);
  const res = await adminApi<AdminTopUpRow[]>(`/admin/topups?status=${status}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs base="/admin/tolovlar" current={status} items={STATUSES.map((s) => ({ value: s, label: t.admin.topUpStatuses[s] }))} />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.id} className={`${card} grid gap-4 p-5 md:grid-cols-[14rem_1fr]`}>
              {/* Chek rasmi: backend huquqni tekshiradi; rasm faqat adminga ko'rinadi */}
              <a href={`/api/receipt/${r.id}`} target="_blank" rel="noopener noreferrer" title={t.admin.openReceipt} className="block overflow-hidden rounded-xl border border-line bg-background">
                {/* eslint-disable-next-line @next/next/no-img-element -- himoyalangan (cookie bilan) rasm, optimizatsiya kerak emas */}
                <img src={`/api/receipt/${r.id}`} alt={t.wallet.receipt} className="h-48 w-full object-cover md:h-56" loading="lazy" />
              </a>
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-2xl font-black tabular-nums">{formatSom(r.amount)}</span>
                  <span className="font-semibold">{r.user.name ?? "—"}</span>
                  <span className="font-mono text-sm text-muted">{r.user.phone}</span>
                  <span className="text-sm text-muted">{new Date(r.createdAt).toLocaleString("uz-UZ")}</span>
                </div>
                {r.note && <p className="text-sm">«{r.note}»</p>}
                {r.status === "APPROVED" && r.creditedAmount !== null && (
                  <p className="text-sm font-semibold text-good">
                    {t.admin.creditedAmount}: {formatSom(r.creditedAmount)}
                  </p>
                )}
                {r.rejectionReason && (
                  <p className="text-sm text-bad">
                    {t.admin.reason}: {r.rejectionReason}
                  </p>
                )}
                {r.status === "PENDING" && (
                  <div className="flex flex-wrap items-start gap-3">
                    <ApproveTopUp topUpId={r.id} claimed={r.amount} />
                    <ReasonAction path={`/topups/${r.id}/reject`} label={t.admin.reject} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

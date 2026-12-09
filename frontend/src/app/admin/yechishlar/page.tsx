import type { Metadata } from "next";
import { Suspense } from "react";
import { PayAction, ReasonAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { formatSom } from "@/lib/format";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminPayoutRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.payouts };

const STATUSES = ["REQUESTED", "PAID", "REJECTED"] as const;

export default function AdminPayoutsPage(props: PageProps<"/admin/yechishlar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.payouts}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/yechishlar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const status = STATUSES.find((s) => s === raw) ?? "REQUESTED";
  await requireAdmin(`/admin/yechishlar?status=${status}`);
  const res = await adminApi<AdminPayoutRow[]>(`/admin/payouts?status=${status}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs base="/admin/yechishlar" current={status} items={STATUSES.map((s) => ({ value: s, label: t.admin.payoutStatuses[s] }))} />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((p) => (
            <li key={p.id} className={`${card} space-y-3 p-5`}>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-2xl font-black tabular-nums">{formatSom(p.amount)}</span>
                <span className="font-semibold">{p.teacher.name ?? "—"}</span>
                <span className="font-mono text-sm text-muted">{p.teacher.phone}</span>
                <span className="text-sm text-muted">{new Date(p.requestedAt).toLocaleDateString("uz-UZ")}</span>
              </div>
              <p className="text-sm">
                {t.admin.destination}: <span className="font-mono font-semibold">{p.destination}</span>
              </p>
              {p.externalRef && <p className="text-sm text-muted">{p.externalRef}</p>}
              {p.rejectionReason && (
                <p className="text-sm text-bad">
                  {t.admin.reason}: {p.rejectionReason}
                </p>
              )}
              {p.status === "REQUESTED" && (
                <div className="flex flex-wrap items-start gap-3">
                  <PayAction payoutId={p.id} />
                  <ReasonAction path={`/payouts/${p.id}/reject`} label={t.admin.reject} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { formatSom } from "@/lib/format";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminOrderRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.orders };

const STATUSES = ["PAID", "REFUNDED", "PENDING", "FAILED"] as const;

export default function AdminOrdersPage(props: PageProps<"/admin/buyurtmalar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.orders}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/buyurtmalar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const status = STATUSES.find((s) => s === raw) ?? "PAID";
  await requireAdmin(`/admin/buyurtmalar?status=${status}`);
  const res = await adminApi<AdminOrderRow[]>(`/admin/orders?status=${status}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs base="/admin/buyurtmalar" current={status} items={STATUSES.map((s) => ({ value: s, label: t.admin.orderStatuses[s] }))} />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((o) => (
            <li key={o.id} className={`${card} space-y-2 p-5`}>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-xl font-black tabular-nums">{formatSom(o.amount)}</span>
                <span className="font-semibold">{o.course}</span>
                <span className="text-sm text-muted">{new Date(o.paidAt ?? o.createdAt).toLocaleDateString("uz-UZ")}</span>
              </div>
              <p className="text-sm text-muted">
                {t.admin.student}: <b className="text-foreground">{o.student.name ?? "—"}</b> <span className="font-mono">{o.student.phone}</span> ·{" "}
                {t.admin.teacher}: {o.teacherName ?? "—"} · {t.admin.commission}: {o.commissionBps / 100}% · {o.provider}
              </p>
              {o.status === "PAID" && <ConfirmAction path={`/orders/${o.id}/refund`} label={t.admin.refund} confirm={o.provider === "BALANCE" ? t.admin.confirmRefundWallet : t.admin.confirmRefund} tone="danger" />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

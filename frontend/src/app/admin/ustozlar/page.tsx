import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmAction, ReasonAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminTeacherRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.teachers };

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export default function AdminTeachersPage(props: PageProps<"/admin/ustozlar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.teachers}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/ustozlar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const status = STATUSES.find((s) => s === raw) ?? "PENDING";
  await requireAdmin(`/admin/ustozlar?status=${status}`);
  const res = await adminApi<AdminTeacherRow[]>(`/admin/teachers?status=${status}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs base="/admin/ustozlar" current={status} items={STATUSES.map((s) => ({ value: s, label: t.admin.teacherStatuses[s] }))} />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.userId} className={`${card} space-y-3 p-5`}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-lg font-bold">{r.name ?? "—"}</h2>
                <span className="font-mono text-sm text-muted">{r.phone}</span>
                <span className="text-sm text-muted">
                  {t.admin.appliedAt}: {new Date(r.createdAt).toLocaleDateString("uz-UZ")}
                </span>
              </div>
              {r.bio && <p className="whitespace-pre-line leading-7">{r.bio}</p>}
              {r.status === "PENDING" && (
                <div className="flex flex-wrap items-start gap-3">
                  <ConfirmAction path={`/teachers/${r.userId}/approve`} label={t.admin.approve} confirm={t.admin.confirmApprove} />
                  <ReasonAction path={`/teachers/${r.userId}/reject`} label={t.admin.reject} required={false} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

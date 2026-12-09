import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { Stars } from "@/components/stars";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminReviewRow } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.reviews };

const STATES = ["false", "true"] as const;

export default function AdminReviewsPage(props: PageProps<"/admin/sharhlar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.reviews}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/sharhlar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const hidden = STATES.find((s) => s === raw) ?? "false";
  await requireAdmin(`/admin/sharhlar?status=${hidden}`);
  const res = await adminApi<AdminReviewRow[]>(`/admin/reviews?hidden=${hidden}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs
        base="/admin/sharhlar"
        current={hidden}
        items={[
          { value: "false", label: t.admin.reviewVisible },
          { value: "true", label: t.admin.reviewHidden },
        ]}
      />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className={`${card} flex flex-wrap items-start justify-between gap-4 p-4`}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <Stars value={r.rating} />
                  <span className="font-semibold">{r.author ?? "—"}</span>
                  <span className="font-mono text-sm text-muted">{r.phone}</span>
                  <span className="text-sm text-muted">{new Date(r.createdAt).toLocaleDateString("uz-UZ")}</span>
                </div>
                <p className="text-sm text-muted">{r.course}</p>
                {r.comment && <p className="whitespace-pre-line">{r.comment}</p>}
              </div>
              <ConfirmAction
                path={`/reviews/${r.id}/${r.hidden ? "unhide" : "hide"}`}
                label={r.hidden ? t.admin.reviewShow : t.admin.reviewHide}
                tone={r.hidden ? "primary" : "danger"}
                confirm={r.hidden ? undefined : t.admin.reviewHideConfirm}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

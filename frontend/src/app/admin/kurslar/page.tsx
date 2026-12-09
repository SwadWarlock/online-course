import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmAction, ReasonAction } from "@/components/admin/actions";
import { StatusTabs } from "@/components/admin/status-tabs";
import { StatusBadge } from "@/components/teacher/status-badge";
import { formatSom } from "@/lib/format";
import { first } from "@/lib/search-params";
import { adminApi, requireAdmin } from "@/lib/session";
import type { AdminCourseRow } from "@/lib/types";
import { btnGhost, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.courses };

const STATUSES = ["IN_REVIEW", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

export default function AdminCoursesPage(props: PageProps<"/admin/kurslar">) {
  return (
    <div className={`${container} py-8`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight">{t.admin.nav.courses}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/kurslar">["searchParams"] }) {
  const raw = first((await searchParams).status);
  const status = STATUSES.find((s) => s === raw) ?? "IN_REVIEW";
  await requireAdmin(`/admin/kurslar?status=${status}`);
  const res = await adminApi<AdminCourseRow[]>(`/admin/courses?status=${status}&limit=100`);
  const rows = res.ok ? res.data : [];

  return (
    <>
      <StatusTabs base="/admin/kurslar" current={status} items={STATUSES.map((s) => ({ value: s, label: t.admin.courseStatuses[s] }))} />
      {rows.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <li key={c.id} className={`${card} space-y-3 p-5`}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="min-w-0 flex-1 text-lg font-bold">{c.title}</h2>
                <StatusBadge status={c.status} />
              </div>
              <p className="text-sm text-muted">
                {t.admin.teacher}: <b className="text-foreground">{c.teacher.name ?? "—"}</b> ·{" "}
                <span className="font-mono">{c.teacher.phone}</span> · {formatSom(c.price)} · {c.moduleCount} {t.admin.modules}
              </p>
              {c.description && <p className="line-clamp-3 text-sm leading-6">{c.description}</p>}
              {c.rejectionReason && c.status === "DRAFT" && (
                <p className="text-sm text-bad">
                  {t.admin.reason}: {c.rejectionReason}
                </p>
              )}
              <div className="flex flex-wrap items-start gap-3">
                <Link href={`/o-qish/${c.id}`} className={`${btnGhost} !min-h-9 !px-3 text-sm`}>
                  {t.admin.review}
                </Link>
                {c.status === "IN_REVIEW" && (
                  <>
                    <ConfirmAction path={`/courses/${c.id}/publish`} label={t.admin.publish} confirm={t.admin.confirmPublish} />
                    <ReasonAction path={`/courses/${c.id}/reject`} label={t.admin.returnCourse} />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

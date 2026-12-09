"use client";

import Link from "next/link";
import { useState } from "react";
import { tapi } from "@/lib/client-api";
import type { Category, EditCourse } from "@/lib/types";
import { btnGhost, btnPrimary, card, container, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText, Notice } from "./alerts";
import { CourseForm } from "./course-form";
import { ReferralLink } from "./referral-link";
import { CoverUploader } from "./cover-uploader";
import { ModuleCard } from "./module-card";
import { StatusBadge } from "./status-badge";

export function CourseEditor({ course, categories, referralUrl }: { course: EditCourse; categories: Category[]; referralUrl: string | null }) {
  const editable = course.status === "DRAFT" || course.status === "PUBLISHED";
  const moduleIds = course.modules.map((m) => m.id);

  return (
    <div className={`${container} space-y-8 py-8`}>
      <div className="space-y-3">
        <Link href="/ustoz/kurslar" className="text-sm text-muted hover:underline">
          ← {t.teacher.backToCourses}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{course.title}</h1>
          <StatusBadge status={course.status} />
          {course.status === "PUBLISHED" && (
            <Link href={`/kurslar/${course.slug}`} className="text-sm font-semibold text-brand underline">
              {t.teacher.viewPublic} →
            </Link>
          )}
        </div>
        {course.status === "DRAFT" && course.rejectionReason && (
          <Notice tone="warn">
            {t.teacher.returned}: {course.rejectionReason}
          </Notice>
        )}
        {course.status === "IN_REVIEW" && <Notice>{t.teacher.lockedReview}</Notice>}
        {course.status === "ARCHIVED" && <Notice tone="warn">{t.teacher.lockedArchived}</Notice>}
      </div>

      <section className={`${card} space-y-4 p-6`}>
        <h2 className="text-xl font-extrabold">{t.teacher.detailsTitle}</h2>
        <CourseForm course={course} categories={categories} disabled={!editable} />
      </section>

      <section className={`${card} space-y-4 p-6`}>
        <h2 className="text-xl font-extrabold">{t.teacher.coverTitle}</h2>
        <CoverUploader courseId={course.id} slug={course.slug} coverUrl={course.coverUrl} disabled={!editable} />
      </section>

      {course.status === "PUBLISHED" && referralUrl && <ReferralLink url={referralUrl} />}

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold">{t.teacher.programTitle}</h2>
        {course.modules.length === 0 && <p className="text-muted">{t.teacher.emptyProgram}</p>}
        {course.modules.map((m, i) => (
          <ModuleCard key={m.id} module={m} courseId={course.id} moduleIds={moduleIds} index={i} editable={editable} />
        ))}
        {editable && <AddModule courseId={course.id} />}
      </section>

      <PublishPanel course={course} />
    </div>
  );
}

function AddModule({ courseId }: { courseId: string }) {
  const { run, busy, error } = useAction();
  const [title, setTitle] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => tapi("POST", `/courses/${courseId}/modules`, { title: title.trim() }).then(() => true));
    if (ok) setTitle("");
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-3">
        <input className={`${field} max-w-md flex-1`} placeholder={t.teacher.moduleName} value={title} onChange={(e) => setTitle(e.target.value)} minLength={2} maxLength={120} required aria-label={t.teacher.moduleName} />
        <button type="submit" disabled={busy} className={btnGhost}>
          + {t.teacher.addModule}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Yuborishdan oldingi tekshiruv ro'yxati (backend ham xuddi shuni tekshiradi) va nashr amallari */
function PublishPanel({ course }: { course: EditCourse }) {
  const { run, busy, error } = useAction();
  const lessons = course.modules.flatMap((m) => m.lessons);
  const checks = [
    { ok: (course.description ?? "").trim().length >= 50, label: t.teacher.checkDescription },
    { ok: course.modules.some((m) => m.lessons.length > 0), label: t.teacher.checkLesson },
    { ok: lessons.filter((l) => l.type === "VIDEO").every((l) => l.video?.status === "READY"), label: t.teacher.checkVideos },
  ];
  const canSubmit = course.status === "DRAFT" && checks.every((c) => c.ok);

  return (
    <section className={`${card} space-y-4 p-6`}>
      <h2 className="text-xl font-extrabold">{t.teacher.publishTitle}</h2>

      {course.status === "DRAFT" && (
        <>
          <div>
            <p className="mb-2 text-sm font-semibold">{t.teacher.checklist}</p>
            <ul className="space-y-1 text-sm">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? "text-good" : "text-muted"}>
                  {c.ok ? "✓" : "○"} {c.label}
                </li>
              ))}
            </ul>
          </div>
          <button className={btnPrimary} disabled={!canSubmit || busy} onClick={() => void run(() => tapi("POST", `/courses/${course.id}/submit`))}>
            {busy ? t.teacher.submitting : t.teacher.submit}
          </button>
        </>
      )}

      {course.status === "IN_REVIEW" && <Notice>{t.teacher.submitted}</Notice>}
      {course.status === "PUBLISHED" && <Notice tone="good">{t.teacher.published}</Notice>}

      {(course.status === "DRAFT" || course.status === "PUBLISHED") && (
        <button
          className="text-sm text-bad underline disabled:opacity-60"
          disabled={busy}
          onClick={() => window.confirm(t.teacher.confirmArchive) && void run(() => tapi("POST", `/courses/${course.id}/archive`))}
        >
          {t.teacher.archive}
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

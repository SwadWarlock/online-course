import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CourseCardSkeleton } from "@/components/course-card";
import { ProgressBar } from "@/components/progress-bar";
import { CourseCover } from "@/components/course-cover";
import { initials } from "@/lib/cover";
import { formatSom } from "@/lib/format";
import { getMyCourses, requireUser } from "@/lib/session";
import { btnGhost, btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.cabinet.title, robots: { index: false } };

export default function CabinetPage() {
  return (
    <div className={`${container} py-10`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight sm:text-4xl">{t.cabinet.title}</h1>
      <Suspense
        fallback={
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {Array.from({ length: 3 }, (_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </div>
        }
      >
        <MyCourses />
      </Suspense>
    </div>
  );
}

async function MyCourses() {
  const user = await requireUser("/kabinet");
  const courses = await getMyCourses();
  const walletCard = (
    <Link href="/hamyon" className={`${card} mb-4 flex flex-wrap items-center justify-between gap-3 p-4 transition hover:shadow-md`}>
      <span>
        <span className="block text-sm text-muted">{t.wallet.balance}</span>
        <span className="text-xl font-black tabular-nums">{formatSom(user.balance)}</span>
      </span>
      <span className="font-semibold text-brand">{t.wallet.topUpTitle} →</span>
    </Link>
  );
  const teacherLink = user.role !== "ADMIN" && (
    <p className="mb-6">
      <Link href={user.role === "TEACHER" ? "/ustoz/kurslar" : "/ustoz"} className="font-semibold text-brand underline">
        {user.role === "TEACHER" ? t.nav.teacherPanel : t.nav.becomeTeacher} →
      </Link>
    </p>
  );

  if (courses.length === 0) {
    return (
      <>
        {walletCard}
        {teacherLink}
        <div className={`${card} space-y-4 p-10 text-center`}>
          <p className="text-muted">{t.cabinet.empty}</p>
          <Link href="/kurslar" className={btnPrimary}>
            {t.cabinet.goCatalog}
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
    {walletCard}
    {teacherLink}
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((c) => (
        <article key={c.courseId} className={`${card} flex flex-col overflow-hidden`}>
          <CourseCover slug={c.slug} coverUrl={c.coverUrl} className="h-28 text-white">
            <span className="text-3xl font-black opacity-90">{initials(c.title)}</span>
          </CourseCover>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <h2 className="line-clamp-2 text-lg font-bold leading-snug">{c.title}</h2>
            {c.teacherName && <p className="text-sm text-muted">{c.teacherName}</p>}
            <ProgressBar percent={c.progress.percent} label={t.cabinet.progress} />
            <p className="text-sm text-muted">
              {c.progress.completedLessons} / {c.progress.totalLessons} {t.course.lessons}
              {c.completedAt && <span className="ml-2 font-semibold text-good">{t.cabinet.completed}</span>}
              {c.certificateCode && (
                <Link href={`/sertifikat/${c.certificateCode}`} className="ml-2 font-semibold text-brand underline">
                  {t.certificate.myCertificate}
                </Link>
              )}
            </p>
            <Link href={`/o-qish/${c.courseId}`} className={`${btnGhost} mt-auto`}>
              {t.cabinet.continue}
            </Link>
          </div>
        </article>
      ))}
    </div>
    </>
  );
}

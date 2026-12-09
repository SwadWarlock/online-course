import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/teacher/alerts";
import { ApplyForm } from "@/components/teacher/apply-form";
import { requireUser, teacherApi } from "@/lib/session";
import type { TeacherProfile } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.becomeTitle, robots: { index: false } };

export default function BecomeTeacherPage() {
  return (
    <div className={`${container} space-y-6 py-10`}>
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t.teacher.becomeTitle}</h1>
      <Suspense fallback={<div className="h-64 max-w-xl animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content />
      </Suspense>
    </div>
  );
}

/** Foydalanuvchi holatiga qarab: ariza formasi, kutish, rad etilgan yoki panelga o'tish */
async function Content() {
  const user = await requireUser("/ustoz");
  if (user.role === "TEACHER") redirect("/ustoz/kurslar");
  if (user.role === "ADMIN") return <Notice>{t.teacher.adminNote}</Notice>;

  const res = await teacherApi<TeacherProfile>("/teachers/me");
  const profile = res.ok ? res.data : null;

  if (!profile) {
    return (
      <>
        <p className="max-w-2xl text-lg text-muted">{t.teacher.becomeIntro}</p>
        <ApplyForm />
      </>
    );
  }
  if (profile.status === "PENDING") {
    return (
      <div className={`${card} max-w-xl space-y-2 p-6`}>
        <h2 className="text-xl font-extrabold">{t.teacher.pendingTitle}</h2>
        <p className="text-muted">{t.teacher.pendingText}</p>
      </div>
    );
  }
  if (profile.status === "REJECTED") {
    return (
      <>
        <Notice tone="warn">
          {t.teacher.rejectedTitle}
          {profile.rejectionReason && `. ${t.teacher.reason}: ${profile.rejectionReason}`}
        </Notice>
        <p className="text-muted">{t.teacher.reapply}</p>
        <ApplyForm initialBio={profile.bio ?? ""} />
      </>
    );
  }
  // Tasdiqlangan, lekin rol hali yangilanmagan holat (kam uchraydi): panelga o'tkazamiz
  redirect("/ustoz/kurslar");
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { BioForm, NameForm } from "@/components/profile-forms";
import { requireUser, teacherApi } from "@/lib/session";
import type { TeacherProfile } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.profile.title, robots: { index: false } };

export default function ProfilePage() {
  return (
    <div className={`${container} max-w-2xl space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight">{t.profile.title}</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireUser("/profil");
  const teacher = user.role === "TEACHER" ? await teacherApi<TeacherProfile>("/teachers/me") : null;
  return (
    <>
      <div className={`${card} space-y-1 p-5`}>
        <p className="text-sm text-muted">{t.profile.phone}</p>
        <p className="font-mono text-lg font-semibold" data-testid="profile-phone">{user.phone}</p>
        <p className="text-sm text-muted">{t.profile.phoneHint}</p>
        <p className="pt-2 text-sm">
          <span className="rounded-full bg-brand-soft px-3 py-1 font-semibold text-brand">{t.profile.role[user.role]}</span>
        </p>
      </div>
      <NameForm name={user.name ?? ""} />
      {teacher?.ok && (
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold">{t.profile.teacherTitle}</h2>
          <BioForm bio={teacher.data.bio ?? ""} />
        </section>
      )}
    </>
  );
}

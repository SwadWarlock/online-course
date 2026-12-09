import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusBadge } from "@/components/teacher/status-badge";
import { formatSom } from "@/lib/format";
import { requireTeacher, teacherApi } from "@/lib/session";
import type { TeacherCourse } from "@/lib/types";
import { btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.tabCourses };

export default function TeacherCoursesPage() {
  return (
    <div className={`${container} py-8`}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight">{t.teacher.tabCourses}</h1>
        <Link href="/ustoz/kurslar/yangi" className={btnPrimary}>
          + {t.teacher.newCourse}
        </Link>
      </div>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Courses />
      </Suspense>
    </div>
  );
}

async function Courses() {
  await requireTeacher("/ustoz/kurslar");
  const res = await teacherApi<TeacherCourse[]>("/courses/mine");
  const courses = res.ok ? res.data : [];

  if (courses.length === 0) {
    return <p className={`${card} p-10 text-center text-muted`}>{t.teacher.noCourses}</p>;
  }
  return (
    <ul className="space-y-3">
      {courses.map((c) => (
        <li key={c.id}>
          <Link href={`/ustoz/kurslar/${c.id}`} className={`${card} flex flex-wrap items-center gap-3 p-4 transition hover:shadow-md`}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold">{c.title}</p>
              <p className="text-sm text-muted">
                {formatSom(c.price)} · {t.teacher.updated} {new Date(c.updatedAt).toLocaleDateString("uz-UZ")}
              </p>
            </div>
            <StatusBadge status={c.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

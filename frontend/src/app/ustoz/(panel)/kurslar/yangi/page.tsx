import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CourseForm } from "@/components/teacher/course-form";
import { getCategories } from "@/lib/data";
import { requireTeacher } from "@/lib/session";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.newCourse };

export default function NewCoursePage() {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <Link href="/ustoz/kurslar" className="text-sm text-muted hover:underline">
        ← {t.teacher.backToCourses}
      </Link>
      <h1 className="text-3xl font-black tracking-tight">{t.teacher.newCourse}</h1>
      <Suspense fallback={<div className="h-96 max-w-2xl animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireTeacher("/ustoz/kurslar/yangi");
  const categories = await getCategories();
  return <CourseForm categories={categories} />;
}

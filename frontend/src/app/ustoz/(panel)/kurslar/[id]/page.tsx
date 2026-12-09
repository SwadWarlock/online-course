import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourseEditor } from "@/components/teacher/course-editor";
import { getCategories } from "@/lib/data";
import { isUuid } from "@/lib/search-params";
import { requireTeacher, teacherApi } from "@/lib/session";
import { SITE_URL } from "@/lib/site";
import type { EditCourse, TeacherProfile } from "@/lib/types";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.teacher.programTitle };

export default function EditCoursePage(props: PageProps<"/ustoz/kurslar/[id]">) {
  return (
    <Suspense fallback={<div className={`${container} py-8`}><div className="h-96 animate-pulse rounded-2xl bg-line" aria-hidden /></div>}>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: PageProps<"/ustoz/kurslar/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  await requireTeacher(`/ustoz/kurslar/${id}`);

  const [res, categories, me] = await Promise.all([teacherApi<EditCourse>(`/courses/${id}`), getCategories(), teacherApi<TeacherProfile>("/teachers/me")]);
  if (!res.ok) notFound(); // boshqa ustozning kursi ham 404
  const referralUrl = me.ok ? `${SITE_URL}/kurslar/${res.data.slug}?ref=${me.data.referralCode}` : null;
  return <CourseEditor course={res.data} categories={categories} referralUrl={referralUrl} />;
}

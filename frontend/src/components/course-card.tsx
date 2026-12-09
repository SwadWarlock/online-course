import Link from "next/link";
import { CourseCover } from "@/components/course-cover";
import { initials } from "@/lib/cover";
import { formatSom } from "@/lib/format";
import type { CourseSummary } from "@/lib/types";
import { card } from "@/lib/ui";
import { RatingLine } from "./stars";

export function CourseCard({ course }: { course: CourseSummary }) {
  return (
    <Link
      href={`/kurslar/${course.slug}`}
      className={`${card} group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg`}
    >
      <CourseCover slug={course.slug} coverUrl={course.coverUrl} className="h-36 text-white">
        <span className="text-4xl font-black tracking-tight opacity-90">{initials(course.title)}</span>
        {course.category && (
          <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold backdrop-blur">
            {course.category.name}
          </span>
        )}
      </CourseCover>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug group-hover:text-brand">{course.title}</h3>
        {course.teacherName && <p className="text-sm text-muted">{course.teacherName}</p>}
        <RatingLine rating={course.rating} className="text-muted" />
        <p className="mt-auto pt-2 text-lg font-extrabold">{formatSom(course.price)}</p>
      </div>
    </Link>
  );
}

export function CourseCardSkeleton() {
  return (
    <div className={`${card} overflow-hidden`} aria-hidden>
      <div className="h-36 animate-pulse bg-line" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-4/5 animate-pulse rounded bg-line" />
        <div className="h-4 w-2/5 animate-pulse rounded bg-line" />
        <div className="h-6 w-1/3 animate-pulse rounded bg-line" />
      </div>
    </div>
  );
}

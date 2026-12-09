import type { CourseStatus } from "@/lib/types";
import { t } from "@/lib/uz";

const STYLES: Record<CourseStatus, string> = {
  DRAFT: "bg-line text-muted",
  IN_REVIEW: "bg-brand-soft text-brand",
  PUBLISHED: "bg-good-soft text-good",
  ARCHIVED: "bg-bad-soft text-bad",
};

export function StatusBadge({ status }: { status: CourseStatus }) {
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${STYLES[status]}`}>
      {t.teacher.statuses[status]}
    </span>
  );
}

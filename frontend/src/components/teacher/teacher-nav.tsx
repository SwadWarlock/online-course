"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/lib/uz";

const TABS = [
  { href: "/ustoz/kurslar", label: t.teacher.tabCourses },
  { href: "/ustoz/daromad", label: t.teacher.tabEarnings },
  { href: "/ustoz/tarif", label: t.teacher.tabPlan },
];

export function TeacherNav() {
  const pathname = usePathname();
  return (
    <nav aria-label={t.teacher.panel} className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl gap-1 px-4 sm:px-6">
        {TABS.map((tab) => {
          const active = pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`border-b-2 px-4 py-3 text-sm font-semibold sm:text-base ${
                active ? "border-brand text-brand" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

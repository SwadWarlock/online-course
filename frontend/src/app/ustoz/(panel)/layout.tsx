import type { Metadata } from "next";
import { Suspense } from "react";
import { TeacherNav } from "@/components/teacher/teacher-nav";

export const metadata: Metadata = { robots: { index: false } };

export default function PanelLayout({ children }: LayoutProps<"/ustoz">) {
  return (
    <>
      {/* usePathname() soʻrov paytida maʼlum boʻladi, shuning uchun Suspense ichida */}
      <Suspense fallback={<div className="h-[49px] border-b border-line bg-surface" aria-hidden />}>
        <TeacherNav />
      </Suspense>
      {children}
    </>
  );
}

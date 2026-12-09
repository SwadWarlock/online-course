import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: { default: t.admin.panel, template: `%s · ${t.admin.panel}` }, robots: { index: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      {/* usePathname() soʻrov paytida maʼlum boʻladi, shuning uchun Suspense ichida */}
      <Suspense fallback={<div className="h-[49px] border-b border-line bg-surface" aria-hidden />}>
        <AdminNav />
      </Suspense>
      {children}
    </>
  );
}

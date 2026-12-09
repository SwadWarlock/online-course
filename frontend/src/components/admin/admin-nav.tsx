"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/lib/uz";

const TABS = [
  { href: "/admin", label: t.admin.nav.dashboard, exact: true },
  { href: "/admin/ustozlar", label: t.admin.nav.teachers },
  { href: "/admin/kurslar", label: t.admin.nav.courses },
  { href: "/admin/sharhlar", label: t.admin.nav.reviews },
  { href: "/admin/tolovlar", label: t.admin.nav.topups },
  { href: "/admin/yechishlar", label: t.admin.nav.payouts },
  { href: "/admin/buyurtmalar", label: t.admin.nav.orders },
  { href: "/admin/yonalishlar", label: t.admin.nav.categories },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label={t.admin.panel} className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold sm:text-base ${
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

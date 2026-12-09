import Link from "next/link";
import { Suspense } from "react";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";
import { UserMenu } from "./user-menu";

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-background/90 backdrop-blur print:hidden">
      <div className={`${container} flex h-16 items-center gap-2 sm:gap-4`}>
        <Link href="/" className="text-xl font-extrabold tracking-tight">
          Kurs<span className="text-brand">Hub</span>
        </Link>
        <nav className="flex flex-1 items-center gap-1 text-sm font-semibold sm:text-base">
          <Link href="/kurslar" className="rounded-lg px-2 py-2 text-muted hover:bg-brand-soft hover:text-foreground sm:px-3">
            {t.nav.courses}
          </Link>
        </nav>
        {/* Sessiyani oʻqiydi (cookie), shuning uchun Suspense ichida: qolgan sahifa kutmaydi */}
        <Suspense fallback={<div className="h-11 w-24" aria-hidden />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

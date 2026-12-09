import Link from "next/link";
import { formatSom } from "@/lib/format";
import { getUser } from "@/lib/session";
import { btnPrimary } from "@/lib/ui";
import { t } from "@/lib/uz";
import { LogoutButton } from "./logout-button";

const secondary = "hidden rounded-lg px-3 py-2 text-muted hover:bg-brand-soft hover:text-foreground sm:block";

export async function UserMenu() {
  const user = await getUser();
  if (!user) {
    return (
      <Link href="/kirish" className={`${btnPrimary} !min-h-10 !px-4`}>
        {t.nav.login}
      </Link>
    );
  }
  return (
    <div className="flex items-center text-sm font-semibold sm:gap-1 sm:text-base">
      {user.role === "ADMIN" && (
        <Link href="/admin" className="rounded-lg px-2 py-2 whitespace-nowrap text-brand hover:bg-brand-soft sm:px-3">
          {t.nav.adminPanel}
        </Link>
      )}
      {user.role === "TEACHER" && (
        <Link href="/ustoz/kurslar" className={secondary}>
          {t.nav.teacherPanel}
        </Link>
      )}
      {user.role === "STUDENT" && (
        <Link href="/ustoz" className={secondary}>
          {t.nav.becomeTeacher}
        </Link>
      )}
      {user.role !== "ADMIN" && (
        <Link href="/hamyon" className={secondary} title={t.nav.wallet}>
          {t.nav.wallet}: <b className="text-foreground">{formatSom(user.balance)}</b>
        </Link>
      )}
      {/* Admin uchun telefonda joy tejaladi: "Mening kurslarim" faqat kengroq ekranda */}
      <Link
        href="/kabinet"
        className={`rounded-lg px-2 py-2 whitespace-nowrap hover:bg-brand-soft sm:px-3 ${user.role === "ADMIN" ? "hidden sm:block" : ""}`}
      >
        {t.nav.myCourses}
      </Link>
      <Link href="/profil" className={secondary}>
        {t.nav.profile}
      </Link>
      <LogoutButton />
    </div>
  );
}

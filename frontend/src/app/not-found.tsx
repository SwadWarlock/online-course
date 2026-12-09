import Link from "next/link";
import { btnPrimary, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export default function NotFound() {
  return (
    <div className={`${container} py-24 text-center`}>
      <p className="text-6xl font-black text-brand">404</p>
      <h1 className="mt-4 text-2xl font-extrabold">{t.common.notFoundTitle}</h1>
      <p className="mt-2 text-muted">{t.common.notFoundText}</p>
      <Link href="/" className={`${btnPrimary} mt-8`}>
        {t.common.home}
      </Link>
    </div>
  );
}

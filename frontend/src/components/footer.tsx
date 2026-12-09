import Link from "next/link";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line py-8 text-sm text-muted print:hidden">
      <div className={container}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            © {t.brand}. {t.footer.rights}
          </span>
          <nav aria-label={t.footer.links} className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/ustozlar-uchun" className="hover:underline">
              {t.teacherGuide.title}
            </Link>
            <Link href="/shartlar" className="hover:underline">
              {t.legal.terms}
            </Link>
            <Link href="/maxfiylik" className="hover:underline">
              {t.legal.privacy}
            </Link>
            <Link href="/oferta" className="hover:underline">
              {t.legal.offer}
            </Link>
            <Link href="/sertifikat" className="hover:underline">
              {t.certificate.verifyTitle}
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

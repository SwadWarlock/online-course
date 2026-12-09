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
          <Link href="/sertifikat" className="hover:underline">
            {t.certificate.verifyTitle}
          </Link>
        </div>
      </div>
    </footer>
  );
}

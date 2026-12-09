import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line py-8 text-sm text-muted">
      <div className={container}>
        © {t.brand}. {t.footer.rights}
      </div>
    </footer>
  );
}

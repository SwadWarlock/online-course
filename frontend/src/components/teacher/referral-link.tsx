import { CopyButton } from "@/components/wallet/copy-button";
import { card, field } from "@/lib/ui";
import { t } from "@/lib/uz";

/** Ustozning oʻz havolasi (?ref=KOD): shu orqali kelgan xaridlarda komissiya kamroq. */
export function ReferralLink({ url }: { url: string }) {
  return (
    <section className={`${card} space-y-3 p-6`}>
      <h2 className="text-xl font-extrabold">{t.teacher.refTitle}</h2>
      <p className="text-sm text-muted">{t.teacher.refText}</p>
      <div className="flex flex-wrap items-center gap-3">
        <input readOnly value={url} aria-label={t.teacher.refTitle} className={`${field} min-w-0 flex-1`} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton value={url} plain />
      </div>
    </section>
  );
}

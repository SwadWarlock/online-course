import { LEGAL_UPDATED, type Section } from "@/lib/legal";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

/** Huquqiy matn: sarlavha, yangilangan sana va boʻlimlar. [QAVS] ichidagi joylar toʻldirilmaguncha ajratib koʻrsatiladi. */
export function LegalPage({ title, sections }: { title: string; sections: Section[] }) {
  return (
    <div className={`${container} max-w-3xl space-y-6 py-10`}>
      <header className="space-y-2">
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        <p className="text-sm text-muted">
          {t.legal.updated}: {LEGAL_UPDATED}
        </p>
        <p role="note" className={`${card} bg-brand-soft p-4 text-sm`}>
          {t.legal.sampleNotice}
        </p>
      </header>
      {sections.map((s) => (
        <section key={s.title} className="space-y-3">
          <h2 className="text-xl font-extrabold">{s.title}</h2>
          {s.body.map((p, i) => (
            <p key={i} className="leading-7">
              {p.split(/(\[[^\]]+\])/g).map((part, k) =>
                /^\[[^\]]+\]$/.test(part) ? (
                  <mark key={k} className="rounded bg-amber-100 px-1 text-foreground dark:bg-amber-900/40" data-placeholder>
                    {part}
                  </mark>
                ) : (
                  part
                ),
              )}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

import Link from "next/link";

/** Holat bo'yicha filtr (havolalar: JavaScriptsiz ham ishlaydi). */
export function StatusTabs({ base, current, items }: { base: string; current: string; items: { value: string; label: string }[] }) {
  return (
    <div role="tablist" className="mb-6 flex flex-wrap gap-2">
      {items.map((i) => {
        const active = i.value === current;
        return (
          <Link
            key={i.value}
            href={`${base}?status=${i.value}`}
            role="tab"
            aria-selected={active}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              active ? "bg-brand text-brand-ink" : "border border-line bg-surface text-muted hover:text-foreground"
            }`}
          >
            {i.label}
          </Link>
        );
      })}
    </div>
  );
}

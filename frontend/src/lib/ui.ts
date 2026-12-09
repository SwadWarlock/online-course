/** Umumiy Tailwind uslublari: tugma, karta, maydon. Rang tokenlari globals.css da. */
const btn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";

export const btnPrimary = `${btn} bg-brand text-brand-ink hover:opacity-90`;
export const btnGhost = `${btn} border border-line bg-surface text-foreground hover:bg-brand-soft`;
export const card = "rounded-2xl border border-line bg-surface";
export const field =
  "min-h-11 w-full rounded-xl border border-line bg-surface px-4 text-base text-foreground placeholder:text-muted";
export const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

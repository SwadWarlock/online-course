/** Xato yoki muvaffaqiyat xabari (ekran o'quvchilar uchun e'lon qilinadi) */
export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
      {children}
    </p>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "good"; children: React.ReactNode }) {
  const styles = { info: "bg-brand-soft text-foreground", warn: "bg-bad-soft text-bad", good: "bg-good-soft text-good" };
  return <p className={`rounded-xl px-4 py-3 text-sm font-semibold ${styles[tone]}`}>{children}</p>;
}

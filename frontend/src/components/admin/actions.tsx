"use client";

import { useState } from "react";
import { aapi } from "@/lib/client-api";
import { slugify } from "@/lib/format";
import { btnGhost, btnPrimary, card, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "@/components/teacher/alerts";

const small = "!min-h-9 !px-3 text-sm";

/** Bir bosishli amal (ixtiyoriy tasdiqlash savoli bilan): tasdiqlash, eʼlon qilish, qaytarish */
export function ConfirmAction({
  path,
  label,
  confirm,
  tone = "primary",
}: {
  path: string;
  label: string;
  confirm?: string;
  tone?: "primary" | "danger";
}) {
  const { run, busy, error } = useAction();
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={busy}
        className={tone === "primary" ? `${btnPrimary} ${small}` : `${btnGhost} ${small} !text-bad`}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          void run(() => aapi(path));
        }}
      >
        {label}
      </button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Sabab so'raydigan amal (rad etish, qaytarish). `required`: sabab majburiy (kamida 3 belgi). */
export function ReasonAction({ path, label, required = true }: { path: string; label: string; required?: boolean }) {
  const { run, busy, error } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    await run(() => aapi(path, text ? { reason: text } : {}));
  }

  if (!open) {
    return (
      <button type="button" className={`${btnGhost} ${small} !text-bad`} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="w-full space-y-2 rounded-xl border border-line bg-background p-3">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{t.admin.reason}</span>
        <textarea
          className={`${field} min-h-20 py-2`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          minLength={required ? 3 : undefined}
          required={required}
          autoFocus
        />
        <span className="text-xs text-muted">{t.admin.reasonHint}</span>
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || (required && reason.trim().length < 3)} className={`${btnPrimary} ${small}`}>
          {label}
        </button>
        <button type="button" className={`${btnGhost} ${small}`} onClick={() => setOpen(false)}>
          {t.admin.cancel}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Yechish to'landi deb belgilash: pul qo'lda o'tkazilgandan keyin (ixtiyoriy o'tkazma raqami bilan) */
export function PayAction({ payoutId }: { payoutId: string }) {
  const { run, busy, error } = useAction();
  const [ref, setRef] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(t.admin.confirmPaid)) return;
    void run(() => aapi(`/payouts/${payoutId}/pay`, ref.trim() ? { externalRef: ref.trim() } : {}));
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${field} !min-h-9 w-full sm:w-64`} placeholder={t.admin.externalRef} aria-label={t.admin.externalRef} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={100} />
        <button type="submit" disabled={busy} className={`${btnPrimary} ${small}`}>
          {t.admin.markPaid}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Yangi yo'nalish (kategoriya) */
export function CategoryForm() {
  const { run, busy, error } = useAction();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [touchedSlug, setTouchedSlug] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone(false);
    const ok = await run(() => aapi("/categories", { name: name.trim(), slug }).then(() => true));
    if (ok) {
      setDone(true);
      setName("");
      setSlug("");
      setTouchedSlug(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${card} max-w-xl space-y-4 p-6`}>
      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.admin.categoryName}</span>
        <input
          className={field}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!touchedSlug) setSlug(slugify(e.target.value));
          }}
          minLength={2}
          maxLength={60}
          required
        />
      </label>
      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.admin.categorySlug}</span>
        <input
          className={field}
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setTouchedSlug(true);
          }}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          minLength={2}
          maxLength={60}
          required
        />
      </label>
      <button type="submit" disabled={busy} className={btnPrimary}>
        {busy ? t.admin.adding : t.admin.addCategory}
      </button>
      {done && <p className="text-sm font-semibold text-good">✓ {t.admin.categoryAdded}</p>}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Chekni tasdiqlash: summa chekdagi haqiqiy summa bilan to'g'rilanishi mumkin */
export function ApproveTopUp({ topUpId, claimed }: { topUpId: string; claimed: number }) {
  const { run, busy, error } = useAction();
  const [amount, setAmount] = useState(String(claimed));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(t.admin.confirmTopUp)) return;
    const value = Number(amount);
    void run(() => aapi(`/topups/${topUpId}/approve`, value !== claimed ? { amount: value } : {}));
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label className="block space-y-1">
        <span className="text-xs text-muted">{t.admin.approveAmount}</span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${field} !min-h-9 w-44`}
            type="number"
            inputMode="numeric"
            min={1000}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            aria-label={t.admin.approveAmount}
          />
          <button type="submit" disabled={busy} className={`${btnPrimary} ${small}`}>
            {t.admin.approveTopUp}
          </button>
        </div>
      </label>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

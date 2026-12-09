"use client";

import { useState } from "react";
import { tapi } from "@/lib/client-api";
import { formatSom } from "@/lib/format";
import { btnPrimary, card, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

export function PayoutForm({ available, minPayout }: { available: number; minPayout: number }) {
  const { run, busy, error } = useAction();
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSent(false);
    const ok = await run(() => tapi("POST", "/payouts", { amount: Number(amount), destination: destination.trim() }).then(() => true));
    if (ok) {
      setSent(true);
      setAmount("");
    }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-4 p-6`}>
      <h2 className="text-xl font-extrabold">{t.teacher.payoutTitle}</h2>
      <p className="text-sm text-muted">
        {t.teacher.payoutMin}: {formatSom(minPayout)} · {t.teacher.available}: <b>{formatSom(available)}</b>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-sm font-semibold">{t.teacher.payoutAmount}</span>
          <input className={field} type="number" inputMode="numeric" min={minPayout} step={1000} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-semibold">{t.teacher.payoutDestination}</span>
          <input className={field} value={destination} onChange={(e) => setDestination(e.target.value)} minLength={8} maxLength={60} autoComplete="off" required />
        </label>
      </div>
      <button type="submit" disabled={busy} className={btnPrimary}>
        {t.teacher.payoutRequest}
      </button>
      {sent && <p className="text-sm font-semibold text-good">✓ {t.teacher.payoutSent}</p>}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

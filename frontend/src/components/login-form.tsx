"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { normalizePhone, safeNext } from "@/lib/format";
import { btnGhost, btnPrimary, card, field } from "@/lib/ui";
import { t } from "@/lib/uz";

type Step = "phone" | "code";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!res.ok) throw new Error(data?.message ?? t.common.error);
  return data as T;
}

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [botLink, setBotLink] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    const normalized = normalizePhone(phoneInput);
    if (!normalized) {
      setError("Telefon raqamini toʻliq kiriting: 90 123 45 67");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await post<{ phone: string; botLink: string }>("/api/auth/request", { phone: normalized });
      setPhone(data.phone);
      setBotLink(data.botLink);
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!phone) return;
    setBusy(true);
    setError(null);
    try {
      await post("/api/auth/verify", { phone, code });
      router.replace(safeNext(next));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
      setBusy(false);
    }
  }

  return (
    <div className={`${card} mx-auto w-full max-w-md space-y-5 p-6 sm:p-8`}>
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold">{t.login.title}</h1>
        {step === "phone" && <p className="text-muted">{t.login.intro}</p>}
      </div>

      {step === "phone" ? (
        <form onSubmit={requestCode} className="space-y-4" noValidate>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t.login.phone}</span>
            <div className="flex items-center gap-2">
              <span className="grid min-h-11 place-items-center rounded-xl border border-line bg-brand-soft px-3 font-semibold">
                +998
              </span>
              <input
                className={field}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder={t.login.phonePlaceholder}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                maxLength={17}
                autoFocus
              />
            </div>
          </label>
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
            {busy ? t.login.sending : t.login.getCode}
          </button>
          <p className="text-center text-xs text-muted">
            {t.legal.consent}{" "}
            <Link href="/shartlar" className="underline">
              {t.legal.terms}
            </Link>{" "}
            {t.legal.consentAnd}{" "}
            <Link href="/maxfiylik" className="underline">
              {t.legal.privacy}
            </Link>
            {t.legal.consentEnd}
          </p>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-5" noValidate>
          <div className="space-y-3 rounded-xl bg-brand-soft p-4 text-sm">
            <p className="font-semibold">{t.login.botTitle}</p>
            <p className="text-muted">{t.login.botText}</p>
            {botLink && (
              <a href={botLink} target="_blank" rel="noopener noreferrer" className={`${btnGhost} w-full`}>
                {t.login.openBot}
              </a>
            )}
          </div>

          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t.login.code}</span>
            <input
              className={`${field} text-center text-2xl font-bold tracking-[0.4em]`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="······"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              autoFocus
            />
          </label>
          <button type="submit" disabled={busy || code.length !== 6} className={`${btnPrimary} w-full`}>
            {busy ? t.login.verifying : t.login.verify}
          </button>
          <div className="flex justify-between text-sm">
            <button
              type="button"
              className="text-muted underline"
              onClick={() => {
                setStep("phone");
                setCode("");
                setError(null);
              }}
            >
              {t.login.changePhone}
            </button>
            <button type="button" className="text-muted underline" disabled={busy} onClick={() => requestCode()}>
              {t.login.resend}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ClientApiError, errorText } from "@/lib/client-api";
import { formatSom } from "@/lib/format";
import { btnPrimary, card, field } from "@/lib/ui";
import { t } from "@/lib/uz";
import { ErrorText } from "@/components/teacher/alerts";

const MAX_BYTES = 5 * 1024 * 1024; // backend chegarasi bilan bir xil
const TYPES = ["image/jpeg", "image/png", "image/webp"];

function parseMessages(text: string): string[] {
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (Array.isArray(m)) return m.map(String);
    if (typeof m === "string") return [m];
  } catch {
    /* JSON emas */
  }
  return [t.common.error];
}

interface Props {
  min: number;
  max: number;
  /** Kursni sotib olish uchun yetmayotgan summa (boshlang'ich qiymat) */
  need?: number;
}

/** Chek rasmini va summani yuborish (foiz bilan). */
export function TopUpForm({ min, max, need }: Props) {
  const router = useRouter();
  const [amount, setAmount] = useState(need ? String(need) : "");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const urlRef = useRef<string | null>(null);

  /** Tanlangan rasm va uning oldindan ko'rinishi; eski ko'rinish xotiradan bo'shatiladi */
  function replaceFile(f: File | null) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = f ? URL.createObjectURL(f) : null;
    setFile(f);
    setPreview(urlRef.current);
  }

  useEffect(
    () => () => {
      xhrRef.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  function pick(f: File | undefined) {
    setError(null);
    setSent(false);
    if (!f) return replaceFile(null);
    if (!TYPES.includes(f.type)) {
      replaceFile(null);
      return setError(t.wallet.notImage);
    }
    if (f.size > MAX_BYTES) {
      replaceFile(null);
      return setError(t.wallet.tooBig);
    }
    replaceFile(f);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError(t.wallet.chooseFile);
    const value = Number(amount);
    if (!Number.isInteger(value) || value < min || value > max) {
      return setError(`${t.wallet.amount}: ${formatSom(min)} … ${formatSom(max)}`);
    }

    setError(null);
    setSent(false);
    setProgress(0);
    try {
      await fetch("/api/session"); // yuklash proxy'dan chetda: avval tokenni yangilab olamiz
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        const qs = new URLSearchParams({ amount: String(value) });
        if (note.trim()) qs.set("note", note.trim());
        xhr.open("POST", `/api/upload/receipt?${qs}`);
        xhr.setRequestHeader("content-type", file.type);
        xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100));
        xhr.onload = () => (xhr.status === 201 ? resolve() : reject(new ClientApiError(xhr.status, parseMessages(xhr.responseText))));
        xhr.onerror = () => reject(new Error(t.common.error));
        xhr.onabort = () => reject(new DOMException("abort", "AbortError"));
        xhr.send(file);
      });
      setSent(true);
      replaceFile(null);
      setNote("");
      setAmount("");
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch (e2) {
      if (!(e2 instanceof DOMException && e2.name === "AbortError")) setError(errorText(e2));
    } finally {
      xhrRef.current = null;
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <form onSubmit={submit} className={`${card} space-y-4 p-6`}>
      <h2 className="text-xl font-extrabold">{t.wallet.topUpTitle}</h2>
      {need ? (
        <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm font-semibold">
          {t.wallet.need}: {formatSom(need)}
        </p>
      ) : null}

      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.wallet.amount}</span>
        <input className={field} type="number" inputMode="numeric" min={min} max={max} step={1000} value={amount} onChange={(e) => setAmount(e.target.value)} required disabled={busy} />
        <span className="text-xs text-muted">
          {t.wallet.amountHint} ({formatSom(min)} dan)
        </span>
      </label>

      <div className="space-y-2">
        <label htmlFor="receipt-file" className="text-sm font-semibold">
          {t.wallet.receipt}
        </label>
        <input
          id="receipt-file"
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className={`${field} py-2`}
          onChange={(e) => pick(e.target.files?.[0])}
          disabled={busy}
        />
        <span className="block text-xs text-muted">{t.wallet.receiptHint}</span>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- foydalanuvchi tanlagan lokal rasm (blob URL)
          <img src={preview} alt={t.wallet.receipt} className="max-h-72 rounded-xl border border-line object-contain" />
        )}
      </div>

      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.wallet.note}</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} disabled={busy} />
        <span className="text-xs text-muted">{t.wallet.noteHint}</span>
      </label>

      {busy && (
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t.wallet.uploading}>
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
          <span className="w-12 text-right text-sm tabular-nums">{progress}%</span>
        </div>
      )}

      <button type="submit" disabled={busy} className={btnPrimary}>
        {busy ? t.wallet.sending : t.wallet.send}
      </button>
      {sent && (
        <p role="status" className="rounded-xl bg-good-soft px-4 py-3 text-sm font-semibold text-good">
          ✓ {t.wallet.sent}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

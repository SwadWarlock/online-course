"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnGhost, btnPrimary, card, field } from "@/lib/ui";
import { t } from "@/lib/uz";
import type { MyReview } from "@/lib/types";

/** O'quvchi kursni baholaydi (1–5) va ixtiyoriy izoh yozadi; keyin yangilash/o'chirish mumkin. */
export function ReviewForm({ courseId, initial }: { courseId: string; initial: MyReview["review"] }) {
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const exists = initial !== null;

  async function call(method: "PUT" | "DELETE") {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/reviews/${courseId}`, {
        method,
        headers: method === "PUT" ? { "content-type": "application/json" } : undefined,
        body: method === "PUT" ? JSON.stringify({ rating, comment }) : undefined,
      });
      if (!res.ok) {
        const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message;
        throw new Error(typeof m === "string" ? m : t.common.error);
      }
      if (method === "DELETE") {
        setRating(0);
        setComment("");
      } else setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-4 p-5`} aria-labelledby="review-title">
      <h2 id="review-title" className="text-lg font-extrabold">
        {exists ? t.reviews.yourReview : t.reviews.leave}
      </h2>
      {initial?.hidden && <p className="rounded-lg bg-line px-3 py-2 text-sm">{t.reviews.hiddenNotice}</p>}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t.reviews.stars}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" aria-label={`${n}`} />
              <span aria-hidden className={`text-3xl leading-none peer-focus-visible:outline peer-focus-visible:outline-2 ${n <= rating ? "text-amber-500" : "text-line"}`}>
                ★
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{t.reviews.comment}</span>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} placeholder={t.reviews.commentHint} className={`${field} w-full`} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm font-semibold text-good">
          ✓ {t.reviews.saved}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnPrimary} disabled={busy || rating === 0} onClick={() => call("PUT")}>
          {exists ? t.reviews.update : t.reviews.send}
        </button>
        {exists && (
          <button type="button" className={btnGhost} disabled={busy} onClick={() => window.confirm(t.reviews.confirmRemove) && call("DELETE")}>
            {t.reviews.remove}
          </button>
        )}
      </div>
    </section>
  );
}

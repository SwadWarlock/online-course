import { t } from "@/lib/uz";
import type { Rating } from "@/lib/types";

const fmt = (n: number) => n.toString().replace(".", ",");

/** Yulduzchalar (bezak): maʼno `aria-label` da. Qiymat eng yaqin butunga yaxlitlanadi. */
export function Stars({ value, className = "" }: { value: number; className?: string }) {
  const filled = Math.round(value);
  return (
    <span className={`inline-flex text-amber-500 ${className}`} role="img" aria-label={`${t.reviews.stars}: ${fmt(value)} / 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} aria-hidden className={i < filled ? "" : "text-line"}>
          ★
        </span>
      ))}
    </span>
  );
}

/** Reyting qatori: yulduzlar, oʻrtacha va sharhlar soni. Sharh boʻlmasa hech narsa koʻrsatilmaydi. */
export function RatingLine({ rating, className = "" }: { rating: Rating; className?: string }) {
  if (!rating.average || rating.count === 0) return null;
  return (
    <span className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <Stars value={rating.average} />
      <b>{fmt(rating.average)}</b>
      <span className="opacity-75">
        ({rating.count} {t.reviews.count})
      </span>
    </span>
  );
}

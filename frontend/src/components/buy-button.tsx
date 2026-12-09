"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatSom } from "@/lib/format";
import { btnPrimary } from "@/lib/ui";
import { t } from "@/lib/uz";

interface Props {
  courseId: string;
  slug: string;
  price: number;
  loggedIn: boolean;
  /** Hamyondagi balans (kirgan foydalanuvchi uchun) */
  balance?: number;
  /** Sinov toʻlovi (haqiqiy emas) haqida eslatma */
  mock?: boolean;
}

/** Yetmayotgan summa bilan hisobni toʻldirish sahifasi; toʻldirgach kursga qaytadi */
function topUpHref(missing: number, slug: string) {
  return `/hamyon?need=${missing}&next=${encodeURIComponent(`/kurslar/${slug}`)}`;
}

export function BuyButton({ courseId, slug, price, loggedIn, balance = 0, mock }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<number | null>(loggedIn && balance < price ? price - balance : null);

  async function buy() {
    if (!loggedIn) {
      router.push(`/kirish?next=${encodeURIComponent(`/kurslar/${slug}`)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId }),
      });
      const data = (await res.json().catch(() => null)) as { status?: string; url?: string; message?: string; missing?: number | null } | null;

      if (res.status === 402) {
        // Mablag' yetmadi (balans boshqa qurilmada o'zgargan bo'lishi mumkin): to'ldirishga yo'naltiramiz
        setMissing(data?.missing ?? price);
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(data?.message ?? t.common.error);

      if (data?.status === "PAID" || data?.status === "OWNED") {
        router.push(`/o-qish/${courseId}`);
        router.refresh();
        return;
      }
      if (data?.status === "REDIRECT" && data.url?.startsWith("https://")) {
        window.location.href = data.url; // haqiqiy toʻlov tizimi sahifasi
        return;
      }
      throw new Error(t.common.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setBusy(false);
    }
  }

  // Hisobda mablag' yetmaydi: xarid o'rniga hisobni to'ldirish taklif qilinadi
  if (loggedIn && missing !== null) {
    return (
      <div className="space-y-3">
        <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm">
          <span className="font-semibold">{t.wallet.insufficient}</span>
          <br />
          {t.wallet.yourBalance}: <b>{formatSom(balance)}</b> · {t.wallet.missing}: <b>{formatSom(missing)}</b>
        </p>
        <Link href={topUpHref(missing, slug)} className={`${btnPrimary} w-full`}>
          {t.wallet.topUpAndBuy}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={buy} disabled={busy} className={`${btnPrimary} w-full`}>
        {busy ? t.course.buying : loggedIn ? `${t.course.buy} · ${formatSom(price)}` : t.course.loginToBuy}
      </button>
      {loggedIn && !mock && <p className="text-center text-xs text-muted">{t.wallet.yourBalance}: {formatSom(balance)}</p>}
      {mock && loggedIn && <p className="text-center text-xs text-muted">{t.course.mockNote}</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

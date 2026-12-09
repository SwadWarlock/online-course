"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientApiError, errorText, tapi } from "@/lib/client-api";
import type { PlanName } from "@/lib/types";
import { btnGhost, btnPrimary } from "@/lib/ui";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

/** Tarifni hamyondan sotib olish / uzaytirish. Mablag' yetmasa hamyonni toʻldirishga havola chiqadi. */
export function PlanBuyButton({ plan, label, confirmText }: { plan: PlanName; label: string; confirmText?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState(false);

  async function buy() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    setShort(false);
    try {
      await tapi("POST", "/teachers/me/subscription", { plan });
      router.refresh();
    } catch (e) {
      setShort(e instanceof ClientApiError && e.status === 402);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" className={plan === "BUSINESS" ? btnPrimary : btnGhost} disabled={busy} onClick={buy}>
        {busy ? t.teacher.planBuying : label}
      </button>
      <ErrorText>{error}</ErrorText>
      {short && (
        <Link href="/hamyon?next=/ustoz/tarif" className="block text-sm font-semibold text-brand underline">
          {t.teacher.planTopUp} →
        </Link>
      )}
    </div>
  );
}

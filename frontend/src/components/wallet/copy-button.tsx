"use client";

import { useState } from "react";
import { btnGhost } from "@/lib/ui";
import { t } from "@/lib/uz";

/** Nusxalash. Karta raqamida probellar olib tashlanadi; `plain` (havola) matnni oʻzgartirmaydi. */
export function CopyButton({ value, plain = false }: { value: string; plain?: boolean }) {
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(plain ? value : value.replace(/\s/g, ""));
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      /* clipboard ruxsati yo'q: foydalanuvchi qo'lda nusxa oladi */
    }
  }

  return (
    <button type="button" onClick={copy} className={`${btnGhost} !min-h-9 !px-3 text-sm`}>
      {done ? `✓ ${t.wallet.copied}` : t.wallet.copy}
    </button>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, field } from "@/lib/ui";
import { t } from "@/lib/uz";

/** Kodni tozalab (bo'shliq, defis, kichik harf farqi yo'q) sertifikat sahifasiga olib boradi */
export function VerifyForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  return (
    <form
      className="flex flex-wrap gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (raw.length > 0) router.push(`/sertifikat/${raw.slice(0, 40)}`);
      }}
    >
      <input className={`${field} min-w-0 flex-1 font-mono`} value={value} onChange={(e) => setValue(e.target.value)} placeholder="K7M2-9QXA-R4TD" maxLength={20} aria-label={t.certificate.code} autoComplete="off" />
      <button type="submit" className={btnPrimary}>
        {t.certificate.verifyButton}
      </button>
    </form>
  );
}

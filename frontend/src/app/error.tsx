"use client";

import { btnPrimary, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className={`${container} py-24 text-center`}>
      <h1 className="text-2xl font-extrabold">{t.common.error}</h1>
      <button type="button" onClick={reset} className={`${btnPrimary} mt-8`}>
        {t.common.retry}
      </button>
    </div>
  );
}

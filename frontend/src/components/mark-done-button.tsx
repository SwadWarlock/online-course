"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary } from "@/lib/ui";
import { t } from "@/lib/uz";

/** Matnli darsni tugatilgan deb belgilaydi */
export function MarkDoneButton({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function mark() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/progress/${lessonId}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ watchedSec: 0, completed: true }),
      });
      if (!res.ok) throw new Error(t.common.error);
      router.refresh();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={mark} disabled={busy} className={btnPrimary}>
        {busy ? t.learn.marking : t.learn.markDone}
      </button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

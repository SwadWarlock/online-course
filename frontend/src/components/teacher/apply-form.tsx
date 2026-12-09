"use client";

import { useState } from "react";
import { tapi } from "@/lib/client-api";
import { useAction } from "@/lib/use-action";
import { btnPrimary, card, field } from "@/lib/ui";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

/** Ustozlikka ariza (yoki rad etilgandan keyin qayta ariza) */
export function ApplyForm({ initialBio = "" }: { initialBio?: string }) {
  const { run, busy, error } = useAction();
  const [name, setName] = useState("");
  const [bio, setBio] = useState(initialBio);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(() => tapi("POST", "/teachers/apply", { ...(name.trim() ? { name: name.trim() } : {}), bio: bio.trim() }));
  }

  return (
    <form onSubmit={submit} className={`${card} max-w-xl space-y-4 p-6`}>
      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.teacher.name}</span>
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </label>
      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t.teacher.bio}</span>
        <textarea
          className={`${field} min-h-32 py-3`}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={2000}
          required
        />
        <span className="text-xs text-muted">{t.teacher.bioHint}</span>
      </label>
      <button type="submit" disabled={busy || bio.trim().length < 20} className={btnPrimary}>
        {busy ? t.teacher.applying : t.teacher.apply}
      </button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

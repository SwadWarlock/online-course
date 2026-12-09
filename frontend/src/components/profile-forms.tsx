"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientApiError, errorText, tapi } from "@/lib/client-api";
import { btnPrimary, card, field } from "@/lib/ui";
import { t } from "@/lib/uz";

function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await fn();
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, saved, run };
}

function Status({ error, saved }: { error: string | null; saved: boolean }) {
  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm font-semibold text-good">
          ✓ {t.profile.saved}
        </p>
      )}
    </>
  );
}

export function NameForm({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const { busy, error, saved, run } = useSave();
  return (
    <form
      className={`${card} space-y-3 p-5`}
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const res = await fetch("/api/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: value }) });
          if (!res.ok) {
            const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message;
            throw new ClientApiError(res.status, [typeof m === "string" ? m : t.common.error]);
          }
        });
      }}
    >
      <label className="block space-y-1">
        <span className="font-semibold">{t.profile.name}</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} required className={`${field} w-full`} autoComplete="name" />
        <span className="block text-sm text-muted">{t.profile.nameHint}</span>
      </label>
      <Status error={error} saved={saved} />
      <button type="submit" className={btnPrimary} disabled={busy || value.trim() === name}>
        {t.profile.save}
      </button>
    </form>
  );
}

export function BioForm({ bio }: { bio: string }) {
  const [value, setValue] = useState(bio);
  const { busy, error, saved, run } = useSave();
  return (
    <form
      className={`${card} space-y-3 p-5`}
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => void (await tapi("PATCH", "/teachers/me", { bio: value })));
      }}
    >
      <label className="block space-y-1">
        <span className="font-semibold">{t.profile.bio}</span>
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={5} maxLength={2000} required className={`${field} w-full`} />
        <span className="block text-sm text-muted">{t.profile.bioHint}</span>
      </label>
      <Status error={error} saved={saved} />
      <button type="submit" className={btnPrimary} disabled={busy || value.trim() === bio.trim() || value.trim().length < 20}>
        {t.profile.save}
      </button>
    </form>
  );
}

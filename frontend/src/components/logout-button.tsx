"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/lib/uz";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className="rounded-lg px-2 py-2 whitespace-nowrap text-muted hover:bg-brand-soft hover:text-foreground disabled:opacity-60 sm:px-3"
    >
      {t.nav.logout}
    </button>
  );
}

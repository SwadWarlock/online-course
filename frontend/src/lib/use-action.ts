"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { errorText } from "./client-api";

/**
 * Tugma/forma amali uchun: band holati, xato matni va muvaffaqiyatdan keyin sahifa maʼlumotini
 * yangilash (server komponentlar qayta chiziladi). `refresh: false` — yangilamaslik.
 */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts: { refresh?: boolean } = {}): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        const result = await fn();
        if (opts.refresh !== false) router.refresh();
        return result;
      } catch (e) {
        setError(errorText(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  return { run, busy, error, setError };
}

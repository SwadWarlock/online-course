"use client";

import { btnGhost } from "@/lib/ui";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className={btnGhost} onClick={() => window.print()}>
      {label}
    </button>
  );
}

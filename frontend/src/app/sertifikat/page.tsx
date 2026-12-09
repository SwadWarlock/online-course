import type { Metadata } from "next";
import { VerifyForm } from "@/components/verify-form";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.certificate.verifyTitle };

export default function VerifyPage() {
  return (
    <div className={`${container} max-w-2xl space-y-4 py-10`}>
      <h1 className="text-3xl font-black tracking-tight">{t.certificate.verifyTitle}</h1>
      <p className="text-muted">{t.certificate.verifyText}</p>
      <VerifyForm />
    </div>
  );
}

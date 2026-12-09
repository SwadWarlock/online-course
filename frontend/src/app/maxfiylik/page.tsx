import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { PRIVACY } from "@/lib/legal";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.legal.privacy };

export default function Page() {
  return <LegalPage title={t.legal.privacy} sections={PRIVACY} />;
}

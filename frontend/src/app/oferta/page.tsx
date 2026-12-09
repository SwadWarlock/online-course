import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { OFFER } from "@/lib/legal";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.legal.offer };

export default function Page() {
  return <LegalPage title={t.legal.offer} sections={OFFER} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Mavjud boʻlmagan kurs manzili shu sahifaga yoʻnaltiriladi (proxy.ts): notFound() oqim boshlanishidan OLDIN
 * ishlaydi, shuning uchun javob haqiqiy HTTP 404 boʻladi (qidiruv tizimlari uchun).
 */
export default function MissingPage() {
  notFound();
}

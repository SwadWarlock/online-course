/** Saytning ommaviy manzili (sitemap, canonical, OG uchun). Production'da SITE_URL majburiy. */
export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3001").replace(/\/+$/, "");

/** JSON-LD ni <script> ichiga xavfsiz joylash: "<" belgisini kod bilan almashtiradi. */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\u003c");
}

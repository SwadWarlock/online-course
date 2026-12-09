import type { MetadataRoute } from "next";
import { getCourses } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/kurslar`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/sertifikat`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/ustozlar-uchun`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/shartlar`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/maxfiylik`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/oferta`, changeFrequency: "yearly", priority: 0.3 },
  ];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page++) {
    const res = await getCourses({ cursor, limit: 50 });
    for (const c of res.items) entries.push({ url: `${SITE_URL}/kurslar/${encodeURIComponent(c.slug)}`, changeFrequency: "weekly", priority: 0.7 });
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return entries;
}

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_TAG } from "./cache-tags";
import { api } from "./api";
import type { Category, CourseDetail, CourseList, ReviewList } from "./types";

/*
 * Ommaviy (foydalanuvchiga bogʻliq boʻlmagan) maʼlumotlar: serverda keshlanadi.
 * Kesh muddati qisqa: ustoz narx yoki kursni oʻzgartirsa, tez orada koʻrinadi.
 */

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");
  const res = await api<Category[]>("/catalog/categories");
  return res.ok ? res.data : [];
}

export async function getCourses(query: { q?: string; category?: string; cursor?: string; limit?: number }): Promise<CourseList> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.cursor) params.set("cursor", query.cursor);
  params.set("limit", String(query.limit ?? 12));
  const res = await api<CourseList>(`/catalog/courses?${params}`);
  return res.ok ? res.data : { items: [], nextCursor: null };
}

/** Kurs topilmasa null */
export async function getCourseBySlug(slug: string): Promise<CourseDetail | null> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");
  const res = await api<CourseDetail>(`/catalog/courses/${encodeURIComponent(slug)}`);
  return res.ok ? res.data : null;
}

/** Kursning ommaviy sharhlari (birinchi sahifa). Sharh oʻzgarsa katalog tegi bekor qilinadi. */
export async function getCourseReviews(slug: string): Promise<ReviewList | null> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");
  const res = await api<ReviewList>(`/catalog/courses/${encodeURIComponent(slug)}/reviews?limit=10`);
  return res.ok ? res.data : null;
}

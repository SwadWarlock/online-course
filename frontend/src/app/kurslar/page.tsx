import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CourseCard, CourseCardSkeleton } from "@/components/course-card";
import { getCategories, getCourses } from "@/lib/data";
import { first, isUuid } from "@/lib/search-params";
import { btnGhost, btnPrimary, card, container, field } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.catalog.title };

export default function CatalogPage(props: PageProps<"/kurslar">) {
  return (
    <div className={`${container} py-10`}>
      <h1 className="mb-6 text-3xl font-black tracking-tight sm:text-4xl">{t.catalog.title}</h1>
      {/* searchParams soʻrov paytida maʼlum boʻladi, shuning uchun Suspense ichida */}
      <Suspense fallback={<Skeleton />}>
        <Catalog searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <CourseCardSkeleton key={i} />
      ))}
    </div>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/kurslar">["searchParams"] }) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim().slice(0, 100) || undefined;
  const category = first(sp.category)?.slice(0, 60) || undefined;
  const cursorParam = first(sp.cursor);
  const cursor = isUuid(cursorParam) ? cursorParam : undefined;

  const [categories, { items, nextCursor }] = await Promise.all([getCategories(), getCourses({ q, category, cursor })]);

  const nextParams = new URLSearchParams();
  if (q) nextParams.set("q", q);
  if (category) nextParams.set("category", category);
  if (nextCursor) nextParams.set("cursor", nextCursor);

  return (
    <>
      {/* Oddiy GET forma: JavaScriptsiz ham ishlaydi */}
      <form action="/kurslar" method="get" className="mb-8 grid gap-3 sm:grid-cols-[1fr_16rem_auto]">
        <input name="q" defaultValue={q} placeholder={t.catalog.searchPlaceholder} className={field} aria-label={t.catalog.search} />
        <select name="category" defaultValue={category ?? ""} className={field} aria-label={t.catalog.allCategories}>
          <option value="">{t.catalog.allCategories}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button type="submit" className={`${btnPrimary} flex-1`}>
            {t.catalog.search}
          </button>
          {(q || category) && (
            <Link href="/kurslar" className={btnGhost}>
              {t.catalog.reset}
            </Link>
          )}
        </div>
      </form>

      {items.length === 0 ? (
        <p className={`${card} p-10 text-center text-muted`}>{t.catalog.nothing}</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      )}

      {nextCursor && (
        <div className="mt-8 text-center">
          <Link href={`/kurslar?${nextParams}`} className={btnGhost}>
            {t.catalog.next}
          </Link>
        </div>
      )}
    </>
  );
}

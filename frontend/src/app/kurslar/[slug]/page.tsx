import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuyButton } from "@/components/buy-button";
import { RatingLine, Stars } from "@/components/stars";
import { VideoPlayer } from "@/components/video-player";
import { coverGradient } from "@/lib/cover";
import { getCourseBySlug, getCourseReviews, getCourses } from "@/lib/data";
import { formatMinutes, formatSom } from "@/lib/format";
import { getMyCourses, getUser } from "@/lib/session";
import { SITE_URL, safeJsonLd } from "@/lib/site";
import type { CourseDetail } from "@/lib/types";
import { btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

/**
 * Eʼlon qilingan kurslar oldindan maʼlum (sahifa yaratiladi); notaniq slug uchun kurs mavjudligi
 * Suspense'dan OLDIN tekshiriladi, shunda notoʻgʻri havola haqiqiy HTTP 404 qaytaradi (oqim boshlanmasdan).
 */
export async function generateStaticParams() {
  const { items } = await getCourses({ limit: 50 });
  // Backend bilan aloqa boʻlmasa (build paytida) ham maydon kamida bitta qiymat talab qiladi
  return items.length ? items.map((c) => ({ slug: c.slug })) : [{ slug: "-" }];
}

export default async function CoursePage(props: PageProps<"/kurslar/[slug]">) {
  const { slug } = await props.params;
  const course = await getCourseBySlug(slug);
  if (!course) notFound();
  return (
    // Foydalanuvchiga bogʻliq qism (sessiya) soʻrov paytida, shuning uchun Suspense ichida
    <Suspense fallback={<Skeleton />}>
      <CourseContent course={course} />
    </Suspense>
  );
}

function Skeleton() {
  return (
    <div className={`${container} py-10`} aria-hidden>
      <div className="h-48 animate-pulse rounded-2xl bg-line" />
      <div className="mt-6 h-8 w-2/3 animate-pulse rounded bg-line" />
    </div>
  );
}

async function CourseContent({ course }: { course: CourseDetail }) {

  const lessonCount = course.modules.reduce((n, m) => n + m.lessons.length, 0);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd({
            "@context": "https://schema.org",
            "@type": "Course",
            name: course.title,
            description: course.description ?? undefined,
            url: `${SITE_URL}/kurslar/${encodeURIComponent(course.slug)}`,
            inLanguage: course.language,
            provider: { "@type": "Organization", name: t.brand },
            offers: { "@type": "Offer", price: course.price, priceCurrency: "UZS" },
            ...(course.rating.average && course.rating.count > 0
              ? { aggregateRating: { "@type": "AggregateRating", ratingValue: course.rating.average, reviewCount: course.rating.count, bestRating: 5, worstRating: 1 } }
              : {}),
          }),
        }}
      />
      <div className="relative overflow-hidden text-white" style={{ background: coverGradient(course.slug) }}>
        {course.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.coverUrl} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
        )}
        {course.coverUrl && <div className="absolute inset-0 bg-black/55" />}
        <div className={`${container} relative py-10 sm:py-14`}>
          {course.category && (
            <span className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold">{course.category.name}</span>
          )}
          <h1 className="mt-4 max-w-3xl text-3xl font-black leading-tight tracking-tight sm:text-5xl">{course.title}</h1>
          <p className="mt-4 text-white/85">
            {course.teacher.name && (
              <>
                {t.course.teacher}: <b>{course.teacher.name}</b> ·{" "}
              </>
            )}
            {course.modules.length} {t.course.modules} · {lessonCount} {t.course.lessons}
          </p>
          <RatingLine rating={course.rating} className="mt-3 text-white" />
        </div>
      </div>

      <div className={`${container} grid gap-8 py-8 lg:grid-cols-[1fr_22rem]`}>
        <div className="order-2 space-y-8 lg:order-1">
          <Suspense fallback={null}>
            <Preview course={course} />
          </Suspense>

          {course.description && <p className="whitespace-pre-line text-lg leading-8">{course.description}</p>}

          <section>
            <h2 className="mb-4 text-2xl font-extrabold">{t.course.program}</h2>
            <div className="space-y-3">
              {course.modules.map((m, i) => (
                <details key={m.id} open={i === 0} className={`${card} overflow-hidden`}>
                  <summary className="flex cursor-pointer items-center justify-between gap-3 p-4 font-bold">
                    <span>{m.title}</span>
                    <span className="text-sm font-normal text-muted">
                      {m.lessons.length} {t.course.lessons}
                    </span>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {m.lessons.map((l) => (
                      <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                        <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-brand-soft text-xs text-brand">
                          {l.type === "VIDEO" ? "▶" : "≡"}
                        </span>
                        <span className="flex-1">{l.title}</span>
                        {l.isFreePreview && (
                          <span className="rounded-full bg-good-soft px-2 py-0.5 text-xs font-semibold text-good">
                            {t.course.free}
                          </span>
                        )}
                        {l.durationSec ? (
                          <span className="text-sm text-muted">{formatMinutes(l.durationSec)}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>

          <Suspense fallback={null}>
            <Reviews slug={course.slug} />
          </Suspense>
        </div>

        <aside className="order-1 lg:order-2">
          <div className={`${card} space-y-4 p-6 lg:sticky lg:top-24`}>
            <p className="text-3xl font-black">{formatSom(course.price)}</p>
            <Suspense fallback={<div className="h-11 animate-pulse rounded-xl bg-line" aria-hidden />}>
              <BuyPanel course={course} />
            </Suspense>
          </div>
        </aside>
      </div>
    </>
  );
}

/** Foydalanuvchiga bogʻliq qism: sotib olish yoki kursni ochish */
async function BuyPanel({ course }: { course: CourseDetail }) {
  const user = await getUser();
  const owned = user ? (await getMyCourses()).some((c) => c.courseId === course.id) : false;

  if (owned) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-good-soft px-3 py-2 text-sm font-semibold text-good">{t.course.owned}</p>
        <Link href={`/o-qish/${course.id}`} className={`${btnPrimary} w-full`}>
          {t.course.open}
        </Link>
      </div>
    );
  }
  return (
    <BuyButton
      courseId={course.id}
      slug={course.slug}
      price={course.price}
      loggedIn={!!user}
      balance={user?.balance ?? 0}
      mock={process.env.PAYMENT_PROVIDER === "MOCK"}
    />
  );
}

/** Bepul koʻrish: birinchi bepul video dars (faqat kirgan foydalanuvchiga) */
async function Preview({ course }: { course: CourseDetail }) {
  const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.isFreePreview && l.type === "VIDEO");
  if (!lesson) return null;

  const user = await getUser();
  return (
    <section>
      <h2 className="mb-3 text-xl font-extrabold">
        {t.course.previewTitle}: <span className="font-semibold text-muted">{lesson.title}</span>
      </h2>
      {user ? (
        <VideoPlayer lessonId={lesson.id} />
      ) : (
        <Link
          href={`/kirish?next=${encodeURIComponent(`/kurslar/${course.slug}`)}`}
          className="grid aspect-video place-items-center rounded-2xl p-6 text-center text-white transition hover:opacity-95"
          style={{ background: coverGradient(course.slug) }}
        >
          <span className="space-y-3">
            <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-full bg-white/25 text-2xl backdrop-blur">
              ▶
            </span>
            <span className="block text-lg font-semibold">{t.course.previewLogin}</span>
          </span>
        </Link>
      )}
    </section>
  );
}

export async function generateMetadata({ params }: PageProps<"/kurslar/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) return { title: t.common.notFoundTitle, robots: { index: false } };
  const description = (course.description ?? "").replace(/\s+/g, " ").trim().slice(0, 160) || t.home.heroText;
  const path = `/kurslar/${encodeURIComponent(course.slug)}`;
  return {
    title: course.title,
    description,
    alternates: { canonical: path },
    openGraph: { title: course.title, description, url: path, type: "website" },
    twitter: { card: "summary_large_image", title: course.title, description },
  };
}

async function Reviews({ slug }: { slug: string }) {
  const data = await getCourseReviews(slug);
  if (!data || data.items.length === 0) return null;
  return (
    <section aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="mb-4 text-2xl font-extrabold">
        {t.reviews.title}
      </h2>
      <ul className="space-y-3">
        {data.items.map((r) => (
          <li key={r.id} className={`${card} space-y-2 p-4`}>
            <div className="flex flex-wrap items-center gap-3">
              <Stars value={r.rating} />
              <span className="font-semibold">{r.author}</span>
              <span className="text-sm text-muted">{new Date(r.createdAt).toLocaleDateString("uz-UZ")}</span>
            </div>
            {r.comment && <p className="whitespace-pre-line">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

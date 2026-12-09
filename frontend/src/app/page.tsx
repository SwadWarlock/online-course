import Link from "next/link";
import { Suspense } from "react";
import { CourseCard, CourseCardSkeleton } from "@/components/course-card";
import { getCourses } from "@/lib/data";
import { btnGhost, btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export default function Home() {
  return (
    <>
      <section className="border-b border-line bg-gradient-to-br from-brand-soft via-background to-background">
        <div className={`${container} py-16 sm:py-24`}>
          <h1 className="max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-6xl">
            {t.home.heroTitle}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted sm:text-xl">{t.home.heroText}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/kurslar" className={btnPrimary}>
              {t.home.browse}
            </Link>
          </div>
        </div>
      </section>

      <section className={`${container} py-12`}>
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t.home.popular}</h2>
          <Link href="/kurslar" className={`${btnGhost} !min-h-10 !px-4 text-sm`}>
            {t.home.all}
          </Link>
        </div>
        <Suspense fallback={<Grid>{Array.from({ length: 3 }, (_, i) => <CourseCardSkeleton key={i} />)}</Grid>}>
          <Featured />
        </Suspense>
      </section>

      <section className={`${container} pb-8`}>
        <h2 className="mb-6 text-2xl font-extrabold sm:text-3xl">{t.home.howTitle}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {t.home.steps.map((s, i) => (
            <li key={s.title} className={`${card} p-6`}>
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-brand text-lg font-extrabold text-brand-ink">
                {i + 1}
              </span>
              <h3 className="text-lg font-bold">{s.title}</h3>
              <p className="mt-1 text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

async function Featured() {
  const { items } = await getCourses({ limit: 6 });
  if (items.length === 0) return <p className={`${card} p-8 text-center text-muted`}>{t.home.empty}</p>;
  return (
    <Grid>
      {items.map((c) => (
        <CourseCard key={c.id} course={c} />
      ))}
    </Grid>
  );
}

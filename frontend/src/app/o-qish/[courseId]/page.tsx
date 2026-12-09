import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LessonVideo } from "@/components/lesson-video";
import { MarkDoneButton } from "@/components/mark-done-button";
import { ProgressBar } from "@/components/progress-bar";
import { QuizPlayer } from "@/components/quiz-player";
import { ReviewForm } from "@/components/review-form";
import { api } from "@/lib/api";
import { formatFileSize, formatMinutes } from "@/lib/format";
import { first, isUuid } from "@/lib/search-params";
import { getLearnCourse, getToken, requireUser } from "@/lib/session";
import type { MyReview, StudentQuiz } from "@/lib/types";
import { btnGhost, btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { robots: { index: false } };

export default function LearnPage(props: PageProps<"/o-qish/[courseId]">) {
  return (
    <div className={`${container} py-6 sm:py-8`}>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Learn params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Learn({
  params,
  searchParams,
}: {
  params: PageProps<"/o-qish/[courseId]">["params"];
  searchParams: PageProps<"/o-qish/[courseId]">["searchParams"];
}) {
  const { courseId } = await params;
  const lessonParam = first((await searchParams).dars);
  const here = `/o-qish/${courseId}${lessonParam ? `?dars=${encodeURIComponent(lessonParam)}` : ""}`;

  await requireUser(here);
  const res = await getLearnCourse(courseId);
  if (!res.ok) {
    if (res.status === 404 || res.status === 400) notFound();
    if (res.status === 401) redirect(`/kirish?next=${encodeURIComponent(here)}`);
    return (
      <div className={`${card} space-y-4 p-10 text-center`}>
        <p className="text-lg font-semibold">{res.message}</p>
        <Link href="/kurslar" className={btnPrimary}>
          {t.cabinet.goCatalog}
        </Link>
      </div>
    );
  }

  const course = res.data;
  const lessons = course.modules.flatMap((m) => m.lessons);
  if (lessons.length === 0) notFound();

  const requested = isUuid(lessonParam) ? lessons.find((l) => l.id === lessonParam) : undefined;
  if (!requested) {
    // Tugatilgan darsdan keyin sahifa yangilanganda dars oʻzgarib ketmasligi uchun tanlovni manzilga yozamiz
    const start = lessons.find((l) => !l.progress?.completed) ?? lessons[0];
    redirect(`/o-qish/${course.id}?dars=${start.id}`);
  }

  const active = requested;
  const index = lessons.findIndex((l) => l.id === active.id);
  const nextLesson = lessons[index + 1];

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
      <aside className="order-2 space-y-4 lg:order-1">
        <div className={`${card} space-y-3 p-4`}>
          <Link href="/kabinet" className="text-sm text-muted hover:underline">
            ← {t.learn.back}
          </Link>
          <h1 className="text-lg font-extrabold leading-snug">{course.title}</h1>
          {course.progress && <ProgressBar percent={course.progress.percent} label={t.cabinet.progress} />}
          {course.certificateCode && (
            <Link href={`/sertifikat/${course.certificateCode}`} className="block rounded-xl bg-good-soft px-3 py-2 text-sm font-semibold text-good hover:opacity-90" data-testid="certificate-banner">
              🎓 {t.certificate.earned}: {t.certificate.view} →
            </Link>
          )}
        </div>

        <nav aria-label={t.learn.lessons} className="space-y-3">
          {course.modules.map((m) => (
            <div key={m.id} className={`${card} overflow-hidden`}>
              <h2 className="border-b border-line bg-brand-soft px-4 py-2 text-sm font-bold">{m.title}</h2>
              <ul>
                {m.lessons.map((l) => {
                  const current = l.id === active.id;
                  const done = !!l.progress?.completed;
                  return (
                    <li key={l.id}>
                      <Link
                        href={`/o-qish/${course.id}?dars=${l.id}`}
                        aria-current={current ? "page" : undefined}
                        className={`flex items-center gap-3 px-4 py-3 text-sm hover:bg-brand-soft ${
                          current ? "bg-brand-soft font-bold" : ""
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${
                            done ? "bg-good text-white" : "border border-line text-muted"
                          }`}
                        >
                          {done ? "✓" : { VIDEO: "▶", TEXT: "≡", FILE: "⬇", QUIZ: "?" }[l.type]}
                        </span>
                        <span className="flex-1">{l.title}</span>
                        {done && <span className="sr-only">{t.learn.done}</span>}
                        {l.durationSec ? <span className="text-xs text-muted">{formatMinutes(l.durationSec)}</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <section className="order-1 min-w-0 space-y-5 lg:order-2">
        <h2 className="text-2xl font-extrabold leading-snug sm:text-3xl">{active.title}</h2>

        {active.type === "VIDEO" ? (
          active.hasVideo ? (
            <LessonVideo key={active.id} lessonId={active.id} startAt={active.progress?.watchedSec ?? 0} track={course.progress !== null} />
          ) : (
            <p className={`${card} p-8 text-center text-muted`}>{t.learn.noVideo}</p>
          )
        ) : active.type === "QUIZ" ? (
          <QuizSection lessonId={active.id} />
        ) : active.type === "FILE" ? (
          <>
            {active.fileName ? (
              <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-6`}>
                <div className="min-w-0">
                  <p className="break-words text-lg font-bold" data-testid="file-name">{active.fileName}</p>
                  <p className="text-sm text-muted">
                    {active.fileSize ? `${t.fileLesson.size}: ${formatFileSize(active.fileSize)} · ` : ""}
                    {t.fileLesson.downloadHint}
                  </p>
                </div>
                {/* Oddiy havola: fayl oqim bilan yuklab olinadi (Next navigatsiyasi emas) */}
                <a href={`/api/lesson-file/${active.id}`} download className={btnPrimary}>
                  ⬇ {t.fileLesson.download}
                </a>
              </div>
            ) : (
              <p className={`${card} p-8 text-center text-muted`}>{t.fileLesson.noFile}</p>
            )}
            {active.progress?.completed ? (
              <p className="font-semibold text-good">✓ {t.learn.done}</p>
            ) : (
              course.progress !== null && <MarkDoneButton lessonId={active.id} />
            )}
          </>
        ) : (
          <>
            <article className={`${card} whitespace-pre-wrap p-6 text-lg leading-8`}>{active.content}</article>
            {active.progress?.completed ? (
              <p className="font-semibold text-good">✓ {t.learn.done}</p>
            ) : (
              // Ko'rib chiqayotgan ustoz/admin o'quvchi emas (progress yo'q): tugatish tugmasi kerak emas
              course.progress !== null && <MarkDoneButton lessonId={active.id} />
            )}
          </>
        )}

        {nextLesson && (
          <Link href={`/o-qish/${course.id}?dars=${nextLesson.id}`} className={btnGhost}>
            {t.learn.next}: {nextLesson.title} →
          </Link>
        )}

        {course.progress !== null && <MyReviewForm courseId={course.id} />}
      </section>
    </div>
  );
}

/** Faqat kursga yozilgan oʻquvchiga (huquqni backend belgilaydi) */
async function MyReviewForm({ courseId }: { courseId: string }) {
  const res = await api<MyReview>(`/my/reviews/${courseId}`, { token: (await getToken()) ?? undefined });
  if (!res.ok || !res.data.canReview) return null;
  return <ReviewForm courseId={courseId} initial={res.data.review} />;
}

/** Test: savollar server tomonida olinadi (to'g'ri javoblarsiz), topshirishni brauzer BFF orqali qiladi */
async function QuizSection({ lessonId }: { lessonId: string }) {
  const res = await api<StudentQuiz>(`/learn/lessons/${lessonId}/quiz`, { token: (await getToken()) ?? undefined });
  if (!res.ok) return <p className={`${card} p-8 text-center text-muted`}>{res.message}</p>;
  return <QuizPlayer key={lessonId} lessonId={lessonId} quiz={res.data} />;
}

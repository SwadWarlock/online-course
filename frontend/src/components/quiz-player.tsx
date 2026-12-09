"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnGhost, btnPrimary, card } from "@/lib/ui";
import { t } from "@/lib/uz";
import type { QuizResult, StudentQuiz } from "@/lib/types";

/** Test topshirish. Baholashni server qiladi; to'g'ri javoblar faqat o'tgandan keyin ko'rsatiladi. */
export function QuizPlayer({ lessonId, quiz }: { lessonId: string; quiz: StudentQuiz }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = quiz.questions.every((q) => answers[q.id]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/quiz/${lessonId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers: quiz.questions.map((q) => ({ questionId: q.id, optionId: answers[q.id] })) }),
      });
      const data = (await res.json().catch(() => null)) as (QuizResult & { message?: unknown }) | null;
      if (!res.ok || !data) throw new Error(typeof data?.message === "string" ? data.message : t.common.error);
      setResult(data);
      router.refresh(); // progress va chap menyudagi ✓ yangilanadi
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setAnswers({});
    setResult(null);
  }

  const correct = (qid: string) => result?.results.find((r) => r.questionId === qid)?.correct;

  return (
    <div className="space-y-5">
      <p className="text-muted">
        {quiz.questions.length} {t.quiz.questions} · {t.quiz.passAt} {quiz.passPercent}%
        {quiz.bestPercent > 0 && (
          <>
            {" "}
            · {t.quiz.best}: <b className="text-foreground">{quiz.bestPercent}%</b>
          </>
        )}
        {quiz.passed && <span className="ml-2 font-semibold text-good">✓ {t.learn.done}</span>}
      </p>

      {!quiz.canAttempt && <p className={`${card} p-4 text-sm`}>{t.quiz.previewOnly}</p>}

      <ol className="space-y-4">
        {quiz.questions.map((q, i) => {
          const verdict = correct(q.id);
          const right = result?.correctOptionIds?.[q.id];
          return (
            <li key={q.id} className={`${card} space-y-3 p-5`}>
              <fieldset disabled={!quiz.canAttempt || result !== null}>
                <legend className="mb-3 text-lg font-bold">
                  {i + 1}. {q.text}
                  {verdict !== undefined && (
                    <span className={`ml-3 text-sm ${verdict ? "text-good" : "text-bad"}`}>{verdict ? `✓ ${t.quiz.right}` : `✗ ${t.quiz.wrong}`}</span>
                  )}
                </legend>
                <div className="space-y-2">
                  {q.options.map((o) => (
                    <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${answers[q.id] === o.id ? "border-brand bg-brand-soft" : "border-line"} ${right === o.id ? "ring-2 ring-good" : ""}`}>
                      <input type="radio" name={`q-${q.id}`} value={o.id} checked={answers[q.id] === o.id} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                      <span>{o.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>

      {result ? (
        <div className={`${card} space-y-3 p-5`} role="status">
          <p className={`text-xl font-extrabold ${result.passed ? "text-good" : "text-bad"}`}>{result.passed ? t.quiz.passed : t.quiz.failed}</p>
          <p>
            {t.quiz.score}: <b data-testid="quiz-score">{result.scorePercent}%</b> ({result.correctCount}/{result.total})
          </p>
          {!result.passed && (
            <button type="button" className={btnGhost} onClick={retry}>
              {t.quiz.retry}
            </button>
          )}
        </div>
      ) : (
        quiz.canAttempt && (
          <div className="space-y-2">
            <button type="button" className={btnPrimary} disabled={busy || !complete} onClick={submit}>
              {busy ? t.quiz.submitting : t.quiz.submit}
            </button>
            {!complete && <p className="text-sm text-muted">{t.quiz.answerAll}</p>}
          </div>
        )
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

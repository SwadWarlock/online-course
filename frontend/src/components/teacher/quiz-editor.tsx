"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorText, tapi } from "@/lib/client-api";
import type { TeacherQuiz } from "@/lib/types";
import { btnGhost, btnPrimary, field } from "@/lib/ui";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

type Draft = { text: string; options: string[]; correctIndex: number };

const blank = (): Draft => ({ text: "", options: ["", ""], correctIndex: 0 });

/** QUIZ darsi: savollar va variantlar. To'g'ri javob faqat serverda saqlanadi (o'quvchiga ko'rinmaydi). */
export function QuizEditor({ lessonId, hasQuiz, disabled = false }: { lessonId: string; hasQuiz: boolean; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pass, setPass] = useState(70);
  const [questions, setQuestions] = useState<Draft[]>([blank()]);

  async function openEditor() {
    setOpen(true);
    setError(null);
    if (!hasQuiz) return;
    setLoading(true);
    try {
      const q = await tapi<TeacherQuiz | null>("GET", `/lessons/${lessonId}/quiz`);
      if (q) {
        setPass(q.passPercent);
        setQuestions(q.questions.map((x) => ({ text: x.text, options: x.options.map((o) => o.text), correctIndex: x.correctIndex })));
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  const patch = (i: number, fn: (d: Draft) => Draft) => setQuestions((qs) => qs.map((q, j) => (j === i ? fn(q) : q)));

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await tapi("PUT", `/lessons/${lessonId}/quiz`, {
        passPercent: pass,
        questions: questions.map((q) => ({ text: q.text.trim(), options: q.options.map((o) => ({ text: o.trim() })), correctIndex: q.correctIndex })),
      });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-background p-3">
        <span className={`text-sm font-semibold ${hasQuiz ? "text-good" : "text-muted"}`} data-testid="lesson-quiz-status">
          {hasQuiz ? `✓ ${t.teacher.typeQuiz}` : t.teacher.quizNone}
        </span>
        {!disabled && (
          <button type="button" className={`${btnGhost} !min-h-9 !px-3 text-sm`} onClick={openEditor}>
            {hasQuiz ? t.teacher.quizEdit : t.teacher.quizCreate}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-line bg-background p-4">
      {loading ? (
        <div className="h-20 animate-pulse rounded-lg bg-line" aria-hidden />
      ) : (
        <>
          <label className="flex items-center gap-3 text-sm font-semibold">
            {t.teacher.quizPass}
            <input type="number" min={1} max={100} value={pass} onChange={(e) => setPass(Number(e.target.value))} className={`${field} !w-24`} />
          </label>

          {questions.map((q, i) => (
            <fieldset key={i} className="space-y-2 rounded-lg border border-line bg-surface p-3">
              <legend className="px-1 text-sm font-bold">
                {t.teacher.quizQuestion} {i + 1}
              </legend>
              <input className={field} value={q.text} onChange={(e) => patch(i, (d) => ({ ...d, text: e.target.value }))} maxLength={500} aria-label={`${t.teacher.quizQuestion} ${i + 1}`} />
              <ul className="space-y-2">
                {q.options.map((o, k) => (
                  <li key={k} className="flex items-center gap-2">
                    <input type="radio" name={`correct-${lessonId}-${i}`} checked={q.correctIndex === k} onChange={() => patch(i, (d) => ({ ...d, correctIndex: k }))} aria-label={`${t.teacher.quizCorrect}: ${k + 1}`} />
                    <input className={`${field} flex-1`} value={o} onChange={(e) => patch(i, (d) => ({ ...d, options: d.options.map((x, m) => (m === k ? e.target.value : x)) }))} maxLength={300} aria-label={`${t.teacher.quizOption} ${k + 1}`} />
                    {q.options.length > 2 && (
                      <button
                        type="button"
                        className="text-sm text-bad"
                        aria-label={t.teacher.delete}
                        onClick={() => patch(i, (d) => ({ ...d, options: d.options.filter((_, m) => m !== k), correctIndex: d.correctIndex === k ? 0 : d.correctIndex > k ? d.correctIndex - 1 : d.correctIndex }))}
                      >
                        ✕
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 text-sm">
                {q.options.length < 6 && (
                  <button type="button" className="font-semibold text-brand underline" onClick={() => patch(i, (d) => ({ ...d, options: [...d.options, ""] }))}>
                    {t.teacher.quizAddOption}
                  </button>
                )}
                {questions.length > 1 && (
                  <button type="button" className="text-bad underline" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                    {t.teacher.quizRemoveQuestion}
                  </button>
                )}
              </div>
            </fieldset>
          ))}

          <div className="flex flex-wrap gap-3">
            {questions.length < 30 && (
              <button type="button" className={btnGhost} onClick={() => setQuestions((qs) => [...qs, blank()])}>
                {t.teacher.quizAddQuestion}
              </button>
            )}
            <button type="button" className={btnPrimary} disabled={saving} onClick={save}>
              {saving ? t.teacher.saving : t.teacher.quizSave}
            </button>
            <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
              {t.teacher.cancel}
            </button>
          </div>
          {saved && (
            <p role="status" className="text-sm font-semibold text-good">
              ✓ {t.teacher.quizSaved}
            </p>
          )}
          <ErrorText>{error}</ErrorText>
        </>
      )}
    </div>
  );
}

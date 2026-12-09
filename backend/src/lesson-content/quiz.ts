import { randomUUID } from 'node:crypto';
import { z } from 'zod';

export const MAX_QUESTIONS = 30;

/** Ustoz yuboradigan test: id'larni server beradi, to'g'ri javob indeks bilan ko'rsatiladi */
export const quizInputSchema = z.object({
  passPercent: z.number().int().min(1).max(100).default(70),
  questions: z
    .array(
      z
        .object({
          text: z.string().trim().min(2).max(500),
          options: z.array(z.object({ text: z.string().trim().min(1).max(300) })).min(2).max(6),
          correctIndex: z.number().int().min(0).max(5),
        })
        .refine((q) => q.correctIndex < q.options.length, { message: 'To‘g‘ri javob variantlar ichida bo‘lishi kerak' }),
    )
    .min(1, 'Kamida bitta savol kerak')
    .max(MAX_QUESTIONS),
});
export type QuizInput = z.infer<typeof quizInputSchema>;

/** Bazada saqlanadigan test (to'g'ri javoblar bilan: o'quvchiga hech qachon berilmaydi) */
export interface StoredQuiz {
  passPercent: number;
  questions: { id: string; text: string; options: { id: string; text: string }[]; correctId: string }[];
}

export function buildQuiz(input: QuizInput, newId: () => string = randomUUID): StoredQuiz {
  return {
    passPercent: input.passPercent,
    questions: input.questions.map((q) => {
      const options = q.options.map((o) => ({ id: newId(), text: o.text }));
      return { id: newId(), text: q.text, options, correctId: options[q.correctIndex]!.id };
    }),
  };
}

/** O'quvchiga ko'rsatiladigan ko'rinish: to'g'ri javoblarsiz */
export function studentQuiz(quiz: StoredQuiz) {
  return {
    passPercent: quiz.passPercent,
    questions: quiz.questions.map((q) => ({ id: q.id, text: q.text, options: q.options })),
  };
}

/** Ustoz tahrirlash uchun: to'g'ri javob indeksi bilan */
export function teacherQuiz(quiz: StoredQuiz) {
  return {
    passPercent: quiz.passPercent,
    questions: quiz.questions.map((q) => ({
      text: q.text,
      options: q.options.map((o) => ({ text: o.text })),
      correctIndex: q.options.findIndex((o) => o.id === q.correctId),
    })),
  };
}

/** Saqlangan JSON haqiqatan test ekanini tekshiradi (qo'lda buzilgan bo'lsa null) */
export function parseStoredQuiz(value: unknown): StoredQuiz | null {
  const ok = z
    .object({
      passPercent: z.number().int().min(1).max(100),
      questions: z
        .array(
          z.object({
            id: z.string(),
            text: z.string(),
            options: z.array(z.object({ id: z.string(), text: z.string() })).min(2),
            correctId: z.string(),
          }),
        )
        .min(1),
    })
    .safeParse(value);
  return ok.success ? ok.data : null;
}

export interface GradeResult {
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  total: number;
  /** Har savol uchun: to'g'rimi (qaysi variant to'g'riligi bu yerda aytilmaydi) */
  results: { questionId: string; correct: boolean }[];
}

/**
 * Baholash. Hamma savolga javob berilishi shart; noma'lum savol/variant yoki takror javob xato (null).
 * Javob berilmagan savol xato hisoblanmaydi: so'rov butunlay rad etiladi.
 */
export function gradeQuiz(quiz: StoredQuiz, answers: { questionId: string; optionId: string }[]): GradeResult | null {
  if (answers.length !== quiz.questions.length) return null;
  const byQuestion = new Map<string, string>();
  for (const a of answers) {
    if (byQuestion.has(a.questionId)) return null;
    byQuestion.set(a.questionId, a.optionId);
  }
  const results: GradeResult['results'] = [];
  for (const q of quiz.questions) {
    const chosen = byQuestion.get(q.id);
    if (chosen === undefined || !q.options.some((o) => o.id === chosen)) return null;
    results.push({ questionId: q.id, correct: chosen === q.correctId });
  }
  const correctCount = results.filter((r) => r.correct).length;
  const scorePercent = Math.round((correctCount / quiz.questions.length) * 100);
  return { scorePercent, passed: scorePercent >= quiz.passPercent, correctCount, total: quiz.questions.length, results };
}

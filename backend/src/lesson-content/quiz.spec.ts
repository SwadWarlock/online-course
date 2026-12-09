import { buildQuiz, gradeQuiz, parseStoredQuiz, quizInputSchema, studentQuiz, teacherQuiz } from './quiz.js';

let n = 0;
const id = () => `id${++n}`;
const input = quizInputSchema.parse({
  passPercent: 60,
  questions: [
    { text: '2+2?', options: [{ text: '3' }, { text: '4' }], correctIndex: 1 },
    { text: 'Poytaxt?', options: [{ text: 'Toshkent' }, { text: 'Samarqand' }, { text: 'Buxoro' }], correctIndex: 0 },
    { text: '1+1?', options: [{ text: '2' }, { text: '3' }], correctIndex: 0 },
  ],
});

describe('quiz', () => {
  it('buildQuiz: id beradi, to‘g‘ri javobni id bilan saqlaydi', () => {
    const q = buildQuiz(input, id);
    expect(q.questions).toHaveLength(3);
    expect(q.questions[0]!.correctId).toBe(q.questions[0]!.options[1]!.id);
    expect(new Set(q.questions.flatMap((x) => [x.id, ...x.options.map((o) => o.id)])).size).toBe(3 + 2 + 3 + 2);
  });

  it('o‘quvchi ko‘rinishida to‘g‘ri javob yo‘q; ustoz ko‘rinishida indeks bor', () => {
    const q = buildQuiz(input, id);
    expect(JSON.stringify(studentQuiz(q))).not.toContain('correct');
    expect(teacherQuiz(q).questions.map((x) => x.correctIndex)).toEqual([1, 0, 0]);
  });

  it('gradeQuiz: foiz va o‘tish chegarasi', () => {
    const q = buildQuiz(input, id);
    const pick = (idx: number[]) => q.questions.map((qq, i) => ({ questionId: qq.id, optionId: qq.options[idx[i]!]!.id }));
    const all = gradeQuiz(q, pick([1, 0, 0]))!;
    expect(all).toMatchObject({ scorePercent: 100, passed: true, correctCount: 3 });
    const two = gradeQuiz(q, pick([1, 0, 1]))!; // 67% ≥ 60
    expect(two).toMatchObject({ scorePercent: 67, passed: true });
    const one = gradeQuiz(q, pick([1, 1, 1]))!; // 33%
    expect(one).toMatchObject({ scorePercent: 33, passed: false });
    expect(one.results.map((r) => r.correct)).toEqual([true, false, false]);
    expect(JSON.stringify(one)).not.toContain('correctId');
  });

  it('gradeQuiz: noto‘g‘ri shakldagi javoblar rad etiladi (null)', () => {
    const q = buildQuiz(input, id);
    const ok = q.questions.map((qq) => ({ questionId: qq.id, optionId: qq.options[0]!.id }));
    expect(gradeQuiz(q, ok)).not.toBeNull();
    expect(gradeQuiz(q, ok.slice(1))).toBeNull(); // yetishmaydi
    expect(gradeQuiz(q, [...ok, ok[0]!])).toBeNull(); // ortiqcha
    expect(gradeQuiz(q, [ok[0]!, ok[0]!, ok[2]!])).toBeNull(); // takror savol
    expect(gradeQuiz(q, [{ ...ok[0]!, optionId: 'yoq' }, ok[1]!, ok[2]!])).toBeNull(); // begona variant
    expect(gradeQuiz(q, [{ ...ok[0]!, questionId: 'yoq' }, ok[1]!, ok[2]!])).toBeNull();
    // boshqa savolning varianti bu savolga mos kelmaydi
    expect(gradeQuiz(q, [{ questionId: q.questions[0]!.id, optionId: q.questions[1]!.options[0]!.id }, ok[1]!, ok[2]!])).toBeNull();
  });

  it('kirish tekshiruvi: variantlar soni, to‘g‘ri indeks, savollar soni', () => {
    const base = { text: 'Savol?', options: [{ text: 'a' }, { text: 'b' }], correctIndex: 0 };
    expect(quizInputSchema.safeParse({ questions: [] }).success).toBe(false);
    expect(quizInputSchema.safeParse({ questions: [{ ...base, correctIndex: 2 }] }).success).toBe(false);
    expect(quizInputSchema.safeParse({ questions: [{ ...base, options: [{ text: 'a' }] }] }).success).toBe(false);
    expect(quizInputSchema.safeParse({ questions: [{ ...base, options: Array.from({ length: 7 }, () => ({ text: 'x' })) }] }).success).toBe(false);
    expect(quizInputSchema.safeParse({ questions: Array.from({ length: 31 }, () => base) }).success).toBe(false);
    expect(quizInputSchema.safeParse({ passPercent: 0, questions: [base] }).success).toBe(false);
    expect(quizInputSchema.parse({ questions: [base] }).passPercent).toBe(70);
  });

  it('parseStoredQuiz: buzilgan JSON null', () => {
    expect(parseStoredQuiz(buildQuiz(input, id))).not.toBeNull();
    expect(parseStoredQuiz({ passPercent: 70 })).toBeNull();
    expect(parseStoredQuiz(null)).toBeNull();
  });
});

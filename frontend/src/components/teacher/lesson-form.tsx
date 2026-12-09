"use client";

import { useState } from "react";
import { tapi } from "@/lib/client-api";
import type { EditLesson, LessonType } from "@/lib/types";
import { btnGhost, btnPrimary, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

type Props =
  | { mode: "create"; moduleId: string; onDone: () => void }
  | { mode: "edit"; lesson: EditLesson; onDone: () => void };

/** Dars qoʻshish yoki tahrirlash. Turi (video/matn/fayl/test) yaratilgandan keyin oʻzgarmaydi. */
export function LessonForm(props: Props) {
  const editing = props.mode === "edit" ? props.lesson : null;
  const { run, busy, error } = useAction();
  const [title, setTitle] = useState(editing?.title ?? "");
  const [type, setType] = useState<LessonType>(editing?.type ?? "VIDEO");
  const [content, setContent] = useState(editing?.content ?? "");
  const [preview, setPreview] = useState(editing?.isFreePreview ?? false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = type === "TEXT" ? content : undefined;
    const ok = await run(() =>
      props.mode === "create"
        ? tapi("POST", `/modules/${props.moduleId}/lessons`, {
            title: title.trim(),
            type,
            ...(text ? { content: text } : {}),
            isFreePreview: preview,
          })
        : tapi("PATCH", `/lessons/${props.lesson.id}`, {
            title: title.trim(),
            ...(type === "TEXT" ? { content: content || null } : {}),
            isFreePreview: preview,
          }),
    ).then((r) => r !== undefined);
    if (ok) props.onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">{t.teacher.lessonTitle}</span>
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} minLength={2} maxLength={120} required autoFocus />
      </label>

      {props.mode === "create" && (
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold">{t.teacher.lessonType}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(["VIDEO", "TEXT", "FILE", "QUIZ"] as const).map((v) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="lesson-type" checked={type === v} onChange={() => setType(v)} />
                {{ VIDEO: t.teacher.typeVideo, TEXT: t.teacher.typeText, FILE: t.teacher.typeFile, QUIZ: t.teacher.typeQuiz }[v]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {type === "TEXT" && (
        <label className="block space-y-1">
          <span className="text-sm font-semibold">{t.teacher.lessonContent}</span>
          <textarea className={`${field} min-h-32 py-3`} value={content} onChange={(e) => setContent(e.target.value)} maxLength={50000} />
        </label>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
        {t.teacher.freePreview}
      </label>

      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? t.teacher.saving : t.teacher.save}
        </button>
        <button type="button" onClick={props.onDone} className={btnGhost}>
          {t.teacher.cancel}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

"use client";

import { useState } from "react";
import { tapi } from "@/lib/client-api";
import { formatMinutes } from "@/lib/format";
import type { EditLesson } from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";
import { FileUploader } from "./file-uploader";
import { LessonForm } from "./lesson-form";
import { QuizEditor } from "./quiz-editor";
import { VideoUploader } from "./video-uploader";

interface Props {
  lesson: EditLesson;
  moduleId: string;
  /** Moduldagi barcha darslar tartibi (tartiblash uchun) */
  siblingIds: string[];
  index: number;
  editable: boolean;
}

const btn = "rounded-lg px-2 py-1 text-sm text-muted hover:bg-brand-soft hover:text-foreground disabled:opacity-40";

export function LessonItem({ lesson, moduleId, siblingIds, index, editable }: Props) {
  const { run, busy, error } = useAction();
  const [editing, setEditing] = useState(false);

  function move(delta: -1 | 1) {
    const ids = [...siblingIds];
    [ids[index], ids[index + delta]] = [ids[index + delta]!, ids[index]!];
    void run(() => tapi("PUT", `/modules/${moduleId}/lessons/order`, { ids }));
  }

  if (editing) {
    return (
      <li className="p-3">
        <LessonForm mode="edit" lesson={lesson} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="space-y-2 p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-soft text-xs text-brand">
          {{ VIDEO: "▶", TEXT: "≡", FILE: "⬇", QUIZ: "?" }[lesson.type]}
        </span>
        <span data-testid="lesson-title" className="min-w-[8rem] flex-1 font-semibold">{lesson.title}</span>
        {lesson.isFreePreview && (
          <span className="rounded-full bg-good-soft px-2 py-0.5 text-xs font-semibold text-good">{t.course.free}</span>
        )}
        {lesson.durationSec ? <span className="text-sm text-muted">{formatMinutes(lesson.durationSec)}</span> : null}
        {editable && (
          <span className="ml-auto flex items-center">
            <button className={btn} disabled={busy || index === 0} onClick={() => move(-1)} aria-label={t.teacher.moveUp}>
              ↑
            </button>
            <button className={btn} disabled={busy || index === siblingIds.length - 1} onClick={() => move(1)} aria-label={t.teacher.moveDown}>
              ↓
            </button>
            <button className={btn} onClick={() => setEditing(true)}>
              {t.teacher.edit}
            </button>
            <button
              className={`${btn} !text-bad`}
              disabled={busy}
              onClick={() => window.confirm(t.teacher.confirmDeleteLesson) && void run(() => tapi("DELETE", `/lessons/${lesson.id}`))}
            >
              {t.teacher.delete}
            </button>
          </span>
        )}
      </div>

      {lesson.type === "VIDEO" && <VideoUploader lessonId={lesson.id} video={lesson.video} disabled={!editable} />}
      {lesson.type === "FILE" && <FileUploader lessonId={lesson.id} fileName={lesson.fileName} fileSize={lesson.fileSize} disabled={!editable} />}
      {lesson.type === "QUIZ" && <QuizEditor lessonId={lesson.id} hasQuiz={lesson.hasQuiz} disabled={!editable} />}
      {lesson.type === "TEXT" && lesson.content && <p className="line-clamp-2 text-sm text-muted">{lesson.content}</p>}
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

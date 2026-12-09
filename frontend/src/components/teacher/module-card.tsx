"use client";

import { useState } from "react";
import { tapi } from "@/lib/client-api";
import type { EditCourse } from "@/lib/types";
import { btnGhost, btnPrimary, card, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";
import { LessonForm } from "./lesson-form";
import { LessonItem } from "./lesson-item";

type Module = EditCourse["modules"][number];

interface Props {
  module: Module;
  courseId: string;
  moduleIds: string[];
  index: number;
  editable: boolean;
}

const btn = "rounded-lg px-2 py-1 text-sm text-muted hover:bg-brand-soft hover:text-foreground disabled:opacity-40";

export function ModuleCard({ module, courseId, moduleIds, index, editable }: Props) {
  const { run, busy, error } = useAction();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(module.title);
  const [adding, setAdding] = useState(false);

  function move(delta: -1 | 1) {
    const ids = [...moduleIds];
    [ids[index], ids[index + delta]] = [ids[index + delta]!, ids[index]!];
    void run(() => tapi("PUT", `/courses/${courseId}/modules/order`, { ids }));
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => tapi("PATCH", `/modules/${module.id}`, { title: title.trim() }).then(() => true));
    if (ok) setRenaming(false);
  }

  const lessonIds = module.lessons.map((l) => l.id);

  return (
    <section className={`${card} overflow-hidden`}>
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-soft px-4 py-3">
        {renaming ? (
          <form onSubmit={rename} className="flex flex-1 flex-wrap items-center gap-2">
            <input className={`${field} !min-h-10 flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} minLength={2} maxLength={120} required autoFocus aria-label={t.teacher.moduleName} />
            <button type="submit" className={`${btnPrimary} !min-h-10 !px-4`} disabled={busy}>
              {t.teacher.save}
            </button>
            <button type="button" className={`${btnGhost} !min-h-10 !px-4`} onClick={() => { setRenaming(false); setTitle(module.title); }}>
              {t.teacher.cancel}
            </button>
          </form>
        ) : (
          <>
            <h3 className="min-w-[8rem] flex-1 font-extrabold">{module.title}</h3>
            {editable && (
              <span className="ml-auto flex items-center">
                <button className={btn} disabled={busy || index === 0} onClick={() => move(-1)} aria-label={t.teacher.moveUp}>
                  ↑
                </button>
                <button className={btn} disabled={busy || index === moduleIds.length - 1} onClick={() => move(1)} aria-label={t.teacher.moveDown}>
                  ↓
                </button>
                <button className={btn} onClick={() => setRenaming(true)}>
                  {t.teacher.edit}
                </button>
                <button
                  className={`${btn} !text-bad`}
                  disabled={busy}
                  onClick={() => window.confirm(t.teacher.confirmDeleteModule) && void run(() => tapi("DELETE", `/modules/${module.id}`))}
                >
                  {t.teacher.delete}
                </button>
              </span>
            )}
          </>
        )}
      </header>

      {module.lessons.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted">{t.teacher.emptyModule}</p>
      ) : (
        <ul className="divide-y divide-line">
          {module.lessons.map((l, i) => (
            <LessonItem key={l.id} lesson={l} moduleId={module.id} siblingIds={lessonIds} index={i} editable={editable} />
          ))}
        </ul>
      )}

      {editable && (
        <div className="border-t border-line p-3">
          {adding ? (
            <LessonForm mode="create" moduleId={module.id} onDone={() => setAdding(false)} />
          ) : (
            <button className={`${btnGhost} !min-h-10 !px-4 text-sm`} onClick={() => setAdding(true)}>
              + {t.teacher.addLesson}
            </button>
          )}
        </div>
      )}
      <div className="px-4 pb-3">
        <ErrorText>{error}</ErrorText>
      </div>
    </section>
  );
}

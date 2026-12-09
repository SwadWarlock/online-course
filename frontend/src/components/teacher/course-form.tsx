"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { tapi } from "@/lib/client-api";
import type { Category, TeacherCourse } from "@/lib/types";
import { btnPrimary, card, field } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

interface Props {
  categories: Category[];
  /** Berilsa tahrirlash, aks holda yangi kurs yaratish */
  course?: TeacherCourse;
  disabled?: boolean;
}

export function CourseForm({ categories, course, disabled = false }: Props) {
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [saved, setSaved] = useState(false);
  const [title, setTitle] = useState(course?.title ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [price, setPrice] = useState(course ? String(course.price) : "");
  const [language, setLanguage] = useState(course?.language ?? "uz");
  const [categoryId, setCategoryId] = useState(course?.categoryId ?? "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const priceNum = Number(price.replace(/\s/g, ""));
    if (course) {
      const ok = await run(() =>
        tapi("PATCH", `/courses/${course.id}`, {
          title: title.trim(),
          description: description.trim() || null,
          price: priceNum,
          language,
          categoryId: categoryId || null,
        }).then(() => true),
      );
      if (ok) setSaved(true);
    } else {
      const created = await run(
        () =>
          tapi<{ id: string }>("POST", "/courses", {
            title: title.trim(),
            ...(description.trim() ? { description: description.trim() } : {}),
            price: priceNum,
            language,
            ...(categoryId ? { categoryId } : {}),
          }),
        { refresh: false },
      );
      if (created) router.push(`/ustoz/kurslar/${created.id}`);
    }
  }

  const wrap = course ? "space-y-4" : `${card} max-w-2xl space-y-4 p-6`;
  return (
    <form onSubmit={submit} className={wrap}>
      <fieldset disabled={disabled || busy} className="space-y-4 disabled:opacity-70">
        <label className="block space-y-2">
          <span className="text-sm font-semibold">{t.teacher.courseTitle}</span>
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} minLength={5} maxLength={120} required />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-semibold">{t.teacher.courseDescription}</span>
          <textarea className={`${field} min-h-32 py-3`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
          <span className="text-xs text-muted">{t.teacher.courseDescriptionHint}</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t.teacher.price}</span>
            <input
              className={field}
              type="number"
              inputMode="numeric"
              min={10000}
              max={100000000}
              step={1000}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
            <span className="text-xs text-muted">{t.teacher.priceHint}</span>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t.teacher.language}</span>
            <select className={field} value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="uz">Oʻzbekcha</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t.teacher.category}</span>
            <select className={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t.teacher.noCategory}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-4">
          <button type="submit" className={btnPrimary}>
            {course ? (busy ? t.teacher.saving : t.teacher.save) : busy ? t.teacher.creating : t.teacher.create}
          </button>
          {saved && !busy && <span className="text-sm font-semibold text-good">✓ {t.teacher.saved}</span>}
        </div>
      </fieldset>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

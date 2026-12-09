"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CourseCover } from "@/components/course-cover";
import { ClientApiError, errorText, tapi } from "@/lib/client-api";
import { btnGhost } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

const MAX_BYTES = 2 * 1024 * 1024; // backend chegarasi bilan bir xil
const TYPES = ["image/jpeg", "image/png", "image/webp"];

function messageOf(text: string): string {
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (typeof m === "string") return m;
  } catch {
    /* JSON emas */
  }
  return t.common.error;
}

export function CoverUploader({ courseId, slug, coverUrl, disabled = false }: { courseId: string; slug: string; coverUrl: string | null; disabled?: boolean }) {
  const router = useRouter();
  const { run, busy: removing, error: removeError } = useAction();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    if (!TYPES.includes(file.type)) return setError(t.teacher.coverNotImage);
    if (file.size > MAX_BYTES) return setError(t.teacher.coverTooBig);
    setUploading(true);
    try {
      await fetch("/api/session"); // yuklash proxy'dan chetda: tokenni oldindan yangilaymiz
      const res = await fetch(`/api/upload/course-cover/${courseId}`, { method: "PUT", body: file, headers: { "content-type": "application/octet-stream" } });
      if (!res.ok) throw new ClientApiError(res.status, [messageOf(await res.text())]);
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <CourseCover slug={slug} coverUrl={coverUrl} className="h-40 max-w-md rounded-xl" />
      <p className="text-sm text-muted">{t.teacher.coverHint}</p>
      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={`${btnGhost} !min-h-9 !px-3 text-sm`} disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? t.teacher.uploading : coverUrl ? t.teacher.coverReplace : t.teacher.coverUpload}
          </button>
          {coverUrl && (
            <button type="button" className="text-sm text-bad underline disabled:opacity-60" disabled={removing || uploading} onClick={() => void run(() => tapi("DELETE", `/courses/${courseId}/cover`))}>
              {t.teacher.coverRemove}
            </button>
          )}
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={t.teacher.coverUpload} onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
      <ErrorText>{error ?? removeError}</ErrorText>
    </div>
  );
}

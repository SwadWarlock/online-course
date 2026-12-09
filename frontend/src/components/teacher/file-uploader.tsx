"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ClientApiError, errorText, tapi } from "@/lib/client-api";
import { formatFileSize } from "@/lib/format";
import { btnGhost } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

const MAX_BYTES = 50 * 1024 * 1024; // backend chegarasi bilan bir xil
const EXT = /\.(pdf|docx|xlsx|pptx|zip|png|jpe?g)$/i;

function messageOf(text: string): string {
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (typeof m === "string") return m;
  } catch {
    /* JSON emas */
  }
  return t.common.error;
}

/** FILE darsi: material yuklash (foiz bilan), almashtirish va olib tashlash. */
export function FileUploader({ lessonId, fileName, fileSize, disabled = false }: { lessonId: string; fileName: string | null; fileSize: number | null; disabled?: boolean }) {
  const router = useRouter();
  const { run, busy: removing, error: removeError } = useAction();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    if (!EXT.test(file.name)) return setError(t.teacher.fileBadType);
    if (file.size > MAX_BYTES) return setError(t.teacher.fileTooBig);
    setProgress(0);
    try {
      await fetch("/api/session"); // yuklash proxy'dan chetda: tokenni oldindan yangilaymiz
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", `/api/upload/lesson-file/${lessonId}?name=${encodeURIComponent(file.name)}`);
        xhr.setRequestHeader("content-type", "application/octet-stream");
        xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new ClientApiError(xhr.status, [messageOf(xhr.responseText)])));
        xhr.onerror = () => reject(new Error(t.common.error));
        xhr.send(file);
      });
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const uploading = progress !== null;
  return (
    <div className="space-y-2 rounded-xl bg-background p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`text-sm font-semibold ${fileName ? "text-good" : "text-muted"}`} data-testid="lesson-file-status">
          {fileName ? `✓ ${fileName}${fileSize ? ` (${formatFileSize(fileSize)})` : ""}` : t.teacher.fileNone}
        </span>
        {!disabled && !uploading && (
          <>
            <button type="button" className={`${btnGhost} !min-h-9 !px-3 text-sm`} onClick={() => inputRef.current?.click()}>
              {fileName ? t.teacher.fileReplace : t.teacher.fileUpload}
            </button>
            {fileName && (
              <button type="button" className="text-sm text-bad underline disabled:opacity-60" disabled={removing} onClick={() => void run(() => tapi("DELETE", `/lessons/${lessonId}/file`))}>
                {t.teacher.fileRemove}
              </button>
            )}
          </>
        )}
        <input ref={inputRef} type="file" accept=".pdf,.docx,.xlsx,.pptx,.zip,.png,.jpg,.jpeg" className="sr-only" aria-label={t.teacher.fileUpload} onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
      </div>
      {!disabled && <p className="text-xs text-muted">{t.teacher.fileHint}</p>}
      {uploading && (
        <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t.teacher.uploading}>
          <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      <ErrorText>{error ?? removeError}</ErrorText>
    </div>
  );
}

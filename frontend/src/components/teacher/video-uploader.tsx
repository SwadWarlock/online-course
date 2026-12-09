"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ClientApiError, errorText, tapi } from "@/lib/client-api";
import type { VideoStatus } from "@/lib/types";
import { btnGhost } from "@/lib/ui";
import { useAction } from "@/lib/use-action";
import { t } from "@/lib/uz";
import { ErrorText } from "./alerts";

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // backend chegarasi bilan bir xil (VIDEO_MAX_UPLOAD_MB)
const POLL_MS = 3000;

interface Props {
  lessonId: string;
  video: { status: VideoStatus; error: string | null } | null;
  disabled?: boolean;
}

function parseMessages(text: string): string[] {
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (Array.isArray(m)) return m.map(String);
    if (typeof m === "string") return [m];
  } catch {
    /* JSON emas */
  }
  return [t.common.error];
}

/**
 * Video yuklash (foiz bilan) va qayta ishlanish holati. Qayta ishlanayotganda sahifa maʼlumoti
 * har 3 soniyada yangilanadi, tayyor boʻlganda toʻxtaydi.
 */
export function VideoUploader({ lessonId, video, disabled = false }: Props) {
  const router = useRouter();
  const { run, busy: removing, error: removeError } = useAction();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processing = video?.status === "UPLOADED" || video?.status === "PROCESSING";
  useEffect(() => {
    if (!processing) return;
    const id = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(id);
  }, [processing, router]);

  // Sahifadan ketilsa yuklash toʻxtatiladi
  useEffect(() => () => xhrRef.current?.abort(), []);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("video/")) return setError(t.teacher.videoNotVideo);
    if (file.size > MAX_BYTES) return setError(t.teacher.videoTooBig);

    setProgress(0);
    try {
      // Yuklash proxy'dan chetda: avval tugagan access tokenni yangilab olamiz
      await fetch("/api/session");
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open("PUT", `/api/upload/lesson-video/${lessonId}`);
        xhr.setRequestHeader("content-type", "application/octet-stream");
        xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () =>
          xhr.status === 202 ? resolve() : reject(new ClientApiError(xhr.status, parseMessages(xhr.responseText)));
        xhr.onerror = () => reject(new Error(t.common.error));
        xhr.onabort = () => reject(new DOMException("abort", "AbortError"));
        xhr.send(file);
      });
      router.refresh();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(errorText(e));
    } finally {
      xhrRef.current = null;
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const uploading = progress !== null;
  const statusText = video
    ? {
        UPLOADED: t.teacher.videoUploaded,
        PROCESSING: t.teacher.videoProcessing,
        READY: t.teacher.videoReady,
        FAILED: t.teacher.videoFailed,
      }[video.status]
    : t.teacher.videoNone;
  const tone = video?.status === "READY" ? "text-good" : video?.status === "FAILED" ? "text-bad" : "text-muted";

  return (
    <div className="space-y-2 rounded-xl bg-background p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`text-sm font-semibold ${tone}`} aria-live="polite">
          {video?.status === "READY" ? "✓ " : ""}
          {statusText}
        </span>

        {!disabled && !uploading && (
          <>
            <button type="button" className={`${btnGhost} !min-h-9 !px-3 text-sm`} onClick={() => inputRef.current?.click()} disabled={processing}>
              {video ? t.teacher.replaceVideo : t.teacher.uploadVideo}
            </button>
            {video && !processing && (
              <button
                type="button"
                className="text-sm text-bad underline disabled:opacity-60"
                disabled={removing}
                onClick={() => window.confirm(t.teacher.confirmDeleteLesson) && void run(() => tapi("DELETE", `/lessons/${lessonId}/video`))}
              >
                {t.teacher.removeVideo}
              </button>
            )}
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="sr-only"
          aria-label={t.teacher.uploadVideo}
          onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
        />
      </div>

      {uploading && (
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t.teacher.uploading}
            >
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
            </div>
            <span className="w-24 text-right text-sm tabular-nums">
              {progress === 100 ? t.teacher.videoProcessing : `${t.teacher.uploading} ${progress}%`}
            </span>
            <button type="button" className="text-sm text-muted underline" onClick={() => xhrRef.current?.abort()}>
              {t.teacher.cancelUpload}
            </button>
          </div>
        </div>
      )}

      {video?.status === "FAILED" && video.error && <p className="text-xs text-muted">{video.error}</p>}
      <ErrorText>{error ?? removeError}</ErrorText>
    </div>
  );
}

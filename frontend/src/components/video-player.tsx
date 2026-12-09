"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/uz";

interface Props {
  lessonId: string;
  /** Davom ettirish joyi (soniya) */
  startAt?: number;
  /** true: koʻrilgan joy serverga yoziladi (faqat sotib olgan oʻquvchi uchun) */
  track?: boolean;
  /** Dars tugatilganda (90% yoki oxiri) bir marta chaqiriladi */
  onCompleted?: () => void;
}

const REPORT_EVERY_MS = 15_000;

/**
 * HLS video pleyer. Pleylist havolasi serverdan olinadi (qisqa muddatli imzolangan);
 * segmentlar AES-128 bilan shifrlangan va hls.js tomonidan ochiladi.
 */
export function VideoPlayer({ lessonId, startAt = 0, track = false, onCompleted }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const completedRef = useRef(false);
  // Davom ettirish joyi faqat boshlanishda oʻqiladi: dars tugagach server yangi qiymat bersa ham pleyer qayta ishga tushmasin
  const startAtRef = useRef(startAt);
  const onCompletedRef = useRef(onCompleted);

  useEffect(() => {
    onCompletedRef.current = onCompleted;
  }, [onCompleted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let hls: import("hls.js").default | null = null;
    let lastReport = 0;
    completedRef.current = false;

    async function report(final = false) {
      if (!track || !video) return;
      const watchedSec = Math.floor(video.currentTime);
      if (watchedSec <= 0 && !final) return;
      lastReport = Date.now();
      try {
        const res = await fetch(`/api/progress/${lessonId}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ watchedSec, ...(final && video.ended ? { completed: true } : {}) }),
          keepalive: true,
        });
        if (res.ok) {
          const data = (await res.json()) as { completed?: boolean };
          if (data.completed && !completedRef.current) {
            completedRef.current = true;
            onCompletedRef.current?.();
          }
        }
      } catch {
        /* keyingi urinishda qayta yuboriladi */
      }
    }

    const onTimeUpdate = () => {
      if (!video.paused && Date.now() - lastReport > REPORT_EVERY_MS) void report();
    };
    const onPause = () => void report(true);
    const onEnded = () => void report(true);
    const onHidden = () => document.visibilityState === "hidden" && void report(true);

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    document.addEventListener("visibilitychange", onHidden);

    (async () => {
      try {
        const res = await fetch(`/api/video/${lessonId}`);
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { message?: string } | null;
          throw new Error(body?.message ?? t.learn.videoError);
        }
        const { playlistUrl } = (await res.json()) as { playlistUrl: string };
        if (cancelled) return;

        const seek = () => {
          const from = startAtRef.current;
          if (from > 5 && video.duration && from < video.duration - 5) video.currentTime = from;
          setLoading(false);
        };

        const { default: Hls } = await import("hls.js");
        if (cancelled) return;
        if (Hls.isSupported()) {
          hls = new Hls();
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) setError(t.learn.videoError);
          });
          video.addEventListener("loadedmetadata", seek, { once: true });
          hls.loadSource(playlistUrl);
          hls.attachMedia(video);
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          // Safari HLS ni oʻzi ijro etadi
          video.addEventListener("loadedmetadata", seek, { once: true });
          video.src = playlistUrl;
        } else {
          throw new Error(t.learn.videoError);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : t.learn.videoError);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onHidden);
      hls?.destroy();
    };
  }, [lessonId, track]);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-black">
      <video ref={videoRef} controls playsInline controlsList="nodownload" className="aspect-video w-full" />
      {loading && !error && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/80">
          {t.common.loading}
        </div>
      )}
      {error && (
        <div role="alert" className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-white">
          {error}
        </div>
      )}
    </div>
  );
}

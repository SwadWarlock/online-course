"use client";

import { useRouter } from "next/navigation";
import { VideoPlayer } from "./video-player";

/**
 * Darsning videosi: tugatilganda sahifa yangilanadi (chap roʻyxatdagi belgi va progress).
 * `track=false`: kursni ko'rib chiqayotgan ustoz/admin (o'quvchi emas): progress yozilmaydi.
 */
export function LessonVideo({ lessonId, startAt, track = true }: { lessonId: string; startAt: number; track?: boolean }) {
  const router = useRouter();
  return <VideoPlayer lessonId={lessonId} startAt={startAt} track={track} onCompleted={() => router.refresh()} />;
}

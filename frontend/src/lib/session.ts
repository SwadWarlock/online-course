import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { api } from "./api";
import { ACCESS_COOKIE } from "./auth-cookies";
import type { LearnCourse, Me, MyCourse } from "./types";

/*
 * Foydalanuvchiga bogʻliq maʼlumotlar. cookies() oʻqiydi, shuning uchun bu funksiyalar
 * faqat <Suspense> ichidagi komponentlardan chaqiriladi. Token yangilash proxy.ts da.
 */

/** Joriy access token (yoʻq boʻlsa null). Bir soʻrov ichida bir marta oʻqiladi. */
export const getToken = cache(async (): Promise<string | null> => {
  return (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
});

/** Kirgan foydalanuvchi yoki null. Backend tokenni har soʻrovda tekshiradi. */
export const getUser = cache(async (): Promise<Me | null> => {
  const token = await getToken();
  if (!token) return null;
  const res = await api<Me>("/me", { token });
  return res.ok ? res.data : null;
});

/** Kirmagan boʻlsa kirish sahifasiga yoʻnaltiradi (kirgandan keyin `next` ga qaytadi). */
export async function requireUser(next: string): Promise<Me> {
  const user = await getUser();
  if (!user) redirect(`/kirish?next=${encodeURIComponent(next)}`);
  return user;
}

export const getMyCourses = cache(async (): Promise<MyCourse[]> => {
  const token = await getToken();
  if (!token) return [];
  const res = await api<MyCourse[]>("/my/courses", { token });
  return res.ok ? res.data : [];
});

/** Sotib olingan kurs mazmuni. Ruxsat yoʻq boʻlsa status bilan xato qaytaradi. */
export async function getLearnCourse(courseId: string) {
  const token = await getToken();
  return api<LearnCourse>(`/learn/courses/${encodeURIComponent(courseId)}`, { token });
}

/** Faqat tasdiqlangan ustozlar uchun sahifalar; boshqalar `/ustoz` ga (ariza sahifasiga) yoʻnaltiriladi. */
export async function requireTeacher(next: string): Promise<Me> {
  const user = await requireUser(next);
  if (user.role !== "TEACHER") redirect("/ustoz");
  return user;
}

/** Ustoz paneli ma'lumotlari (token cookie'dan olinadi) */
export async function teacherApi<T>(path: string) {
  return api<T>(path, { token: await getToken() });
}

/** Faqat adminlar uchun sahifalar. Boshqalarga sahifa mavjud emasdek (404) koʻrinadi. */
export async function requireAdmin(next: string): Promise<Me> {
  const user = await requireUser(next);
  if (user.role !== "ADMIN") notFound();
  return user;
}

/** Admin ro'yxatlari (token cookie'dan olinadi) */
export async function adminApi<T>(path: string) {
  return api<T>(path, { token: await getToken() });
}

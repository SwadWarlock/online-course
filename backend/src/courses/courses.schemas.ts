import { z } from 'zod';

export const MIN_PRICE = 10_000; // so'm
export const MAX_PRICE = 100_000_000;

const price = z.number().int().min(MIN_PRICE).max(MAX_PRICE);

export const idSchema = z.uuid();

export const createCourseSchema = z.object({
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().max(5000).optional(),
  price,
  language: z.enum(['uz']).default('uz'), // tizim faqat o'zbek tilida
  categoryId: z.uuid().optional(),
});

export const updateCourseSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().max(5000).nullable(),
    price,
    language: z.enum(['uz']),
    categoryId: z.uuid().nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Kamida bitta maydon kerak');

export const moduleSchema = z.object({ title: z.string().trim().min(2).max(120) });

// Dars turlari: video, matn, fayl (yuklab olinadigan material) va test. Fayl/video/test mazmuni alohida yuklanadi.
export const createLessonSchema = z.object({
  title: z.string().trim().min(2).max(120),
  type: z.enum(['VIDEO', 'TEXT', 'FILE', 'QUIZ']).default('VIDEO'),
  content: z.string().max(50_000).optional(),
  durationSec: z.number().int().min(1).max(86_400).optional(),
  isFreePreview: z.boolean().default(false),
});

export const updateLessonSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    content: z.string().max(50_000).nullable(),
    durationSec: z.number().int().min(1).max(86_400).nullable(),
    isFreePreview: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Kamida bitta maydon kerak');

export const orderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(200) });

export const rejectSchema = z.object({ reason: z.string().trim().min(3).max(500) });

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(60),
});

export const adminListSchema = z.object({
  status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']).default('IN_REVIEW'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const catalogListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  category: z.string().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
});

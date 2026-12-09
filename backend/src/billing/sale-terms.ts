import type { Plan } from '../generated/prisma/client.js';
import { commissionBps, type SaleSource } from './plans.js';

/** Obuna muddati tugagan ustoz Start tarifiga qaytadi. */
export function effectivePlan(plan: Plan, planUntil: Date | null, now = new Date()): Plan {
  if (plan === 'START') return 'START';
  return planUntil && planUntil > now ? plan : 'START';
}

/**
 * Sotuv shartlari: manba (katalog yoki ustozning o'z havolasi) va komissiya.
 * Hamma to'lov usullari (karta/hamyon, to'lov tizimlari) shu bitta qoidadan foydalanadi.
 */
export function saleTerms(
  teacher: { plan: Plan; planUntil: Date | null; referralCode: string },
  ref?: string,
  now = new Date(),
): { source: SaleSource; bps: number } {
  const source: SaleSource = ref && ref === teacher.referralCode ? 'TEACHER_LINK' : 'MARKETPLACE';
  return { source, bps: commissionBps(effectivePlan(teacher.plan, teacher.planUntil, now), source) };
}

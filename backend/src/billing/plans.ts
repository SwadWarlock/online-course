// Tariflar va komissiya stavkalari. Stavkalar basis points (bps) da: 2000 = 20%.

export type PlanName = 'START' | 'PRO' | 'BUSINESS';
export type SaleSource = 'MARKETPLACE' | 'TEACHER_LINK';

export interface PlanConfig {
  /** Oylik narx, so'm */
  monthlyPrice: bigint;
  /** Platforma katalogi orqali sotuvdagi komissiya */
  marketplaceBps: number;
  /** Ustozning o'z havolasi orqali sotuvdagi komissiya */
  teacherLinkBps: number;
}

export const PLANS: Record<PlanName, PlanConfig> = {
  START: { monthlyPrice: 0n, marketplaceBps: 2000, teacherLinkBps: 1000 },
  PRO: { monthlyPrice: 199_000n, marketplaceBps: 1200, teacherLinkBps: 500 },
  BUSINESS: { monthlyPrice: 499_000n, marketplaceBps: 800, teacherLinkBps: 300 },
};

/** To'lov tizimi komissiyasi (platforma to'laydi): 2% */
export const PROVIDER_FEE_BPS = 200;

export function commissionBps(plan: PlanName, source: SaleSource): number {
  const cfg = PLANS[plan];
  return source === 'MARKETPLACE' ? cfg.marketplaceBps : cfg.teacherLinkBps;
}

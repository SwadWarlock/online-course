import { effectivePlan, saleTerms } from './sale-terms.js';

const future = new Date(Date.now() + 86_400_000);
const past = new Date(Date.now() - 86_400_000);

describe('effectivePlan', () => {
  it('muddati o‘tgan Pro Start bo‘ladi', () => {
    expect(effectivePlan('PRO', past)).toBe('START');
    expect(effectivePlan('PRO', null)).toBe('START');
    expect(effectivePlan('PRO', future)).toBe('PRO');
    expect(effectivePlan('START', future)).toBe('START');
  });
});

describe('saleTerms', () => {
  const t = (plan: 'START' | 'PRO' | 'BUSINESS', until: Date | null) => ({ plan, planUntil: until, referralCode: 'ABCD1234' });

  it('katalog va ustoz havolasi', () => {
    expect(saleTerms(t('START', null))).toEqual({ source: 'MARKETPLACE', bps: 2000 });
    expect(saleTerms(t('START', null), 'ABCD1234')).toEqual({ source: 'TEACHER_LINK', bps: 1000 });
    expect(saleTerms(t('PRO', future))).toEqual({ source: 'MARKETPLACE', bps: 1200 });
    expect(saleTerms(t('PRO', future), 'ABCD1234')).toEqual({ source: 'TEACHER_LINK', bps: 500 });
  });

  it('begona kod ta’sir qilmaydi, muddati o‘tgan tarif Start', () => {
    expect(saleTerms(t('START', null), 'BOSHQA').source).toBe('MARKETPLACE');
    expect(saleTerms(t('BUSINESS', past)).bps).toBe(2000);
  });
});

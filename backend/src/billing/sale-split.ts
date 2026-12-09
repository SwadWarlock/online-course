import { PROVIDER_FEE_BPS } from './plans.js';

export type LedgerAccountKind =
  | 'PROVIDER_CLEARING'
  | 'PROVIDER_FEE'
  | 'PLATFORM_REVENUE'
  | 'TEACHER_BALANCE'
  | 'PAYOUT_CLEARING'
  | 'USER_WALLET'
  | 'PLATFORM_CASH';

export interface SaleSplit {
  amount: bigint;
  commission: bigint;
  providerFee: bigint;
  teacherShare: bigint;
}

export interface PostingLine {
  account: LedgerAccountKind;
  /** Musbat = debet (aktiv/xarajat), manfiy = kredit (majburiyat/daromad) */
  amount: bigint;
}

const BPS = 10_000n;

/** Butun so'mga yaxlitlash: komissiya pastga yaxlitlanadi, qoldiq ustozga qoladi. */
function percent(amount: bigint, bps: number): bigint {
  return (amount * BigInt(bps)) / BPS;
}

export function splitSale(
  amount: bigint,
  commissionRateBps: number,
  providerFeeBps: number = PROVIDER_FEE_BPS,
): SaleSplit {
  if (amount <= 0n) throw new RangeError('Summa musbat bo‘lishi kerak');
  if (commissionRateBps < 0 || commissionRateBps > 10_000) {
    throw new RangeError('Komissiya 0..10000 bps oralig‘ida bo‘lishi kerak');
  }
  const commission = percent(amount, commissionRateBps);
  return {
    amount,
    commission,
    providerFee: percent(amount, providerFeeBps),
    teacherShare: amount - commission,
  };
}

/**
 * Sotuv uchun ikki yozuvli jurnal satrlari. Yig'indi har doim 0.
 *  - to'lov tizimidan (amount − fee) tushadi
 *  - to'lov tizimi komissiyasi xarajat sifatida yoziladi
 *  - ustoz balansi ustozning ulushiga ko'payadi
 *  - platforma daromadi komissiyaga ko'payadi
 */
export function saleEntries(split: SaleSplit): PostingLine[] {
  const lines: PostingLine[] = [
    { account: 'PROVIDER_CLEARING', amount: split.amount - split.providerFee },
    { account: 'PROVIDER_FEE', amount: split.providerFee },
    { account: 'TEACHER_BALANCE', amount: -split.teacherShare },
    { account: 'PLATFORM_REVENUE', amount: -split.commission },
  ];
  const sum = lines.reduce((s, l) => s + l.amount, 0n);
  if (sum !== 0n) throw new Error(`Jurnal balanslanmagan: ${sum}`);
  return lines;
}

/**
 * Hamyondagi balansdan sotuv: to'lov tizimi yo'q, shuning uchun komissiya ham, tranzit hisob ham yo'q.
 *  - hamyon (majburiyat) kamayadi (debet)
 *  - ustoz balansi ustozning ulushiga ko'payadi
 *  - platforma daromadi komissiyaga ko'payadi
 * `split` to'lov tizimi komissiyasi 0 bilan hisoblangan bo'lishi kerak.
 */
export function walletSaleEntries(split: SaleSplit): PostingLine[] {
  if (split.providerFee !== 0n) throw new Error('Hamyon to‘lovida to‘lov tizimi komissiyasi bo‘lmaydi');
  const lines: PostingLine[] = [
    { account: 'USER_WALLET', amount: split.amount },
    { account: 'TEACHER_BALANCE', amount: -split.teacherShare },
    { account: 'PLATFORM_REVENUE', amount: -split.commission },
  ];
  const sum = lines.reduce((s, l) => s + l.amount, 0n);
  if (sum !== 0n) throw new Error(`Jurnal balanslanmagan: ${sum}`);
  return lines;
}

/** Hamyonni to'ldirish (chek tasdiqlandi): kartaga tushgan pul aktiv, hamyon esa majburiyat. */
export function topUpEntries(amount: bigint): PostingLine[] {
  if (amount <= 0n) throw new RangeError('Summa musbat bo‘lishi kerak');
  return [
    { account: 'PLATFORM_CASH', amount }, // debet
    { account: 'USER_WALLET', amount: -amount }, // kredit
  ];
}

/** Obuna to'lovi hamyondan: foydalanuvchi majburiyati kamayadi (debet), platforma daromadi oshadi (kredit). */
export function subscriptionEntries(price: bigint): PostingLine[] {
  if (price <= 0n) throw new RangeError('Narx musbat bo‘lishi kerak');
  return [
    { account: 'USER_WALLET', amount: price },
    { account: 'PLATFORM_REVENUE', amount: -price },
  ];
}

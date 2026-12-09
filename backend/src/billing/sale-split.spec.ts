import { commissionBps } from './plans.js';
import { saleEntries, splitSale } from './sale-split.js';

describe('commissionBps', () => {
  it('tarif va manbaga qarab stavkani qaytaradi', () => {
    expect(commissionBps('START', 'MARKETPLACE')).toBe(2000);
    expect(commissionBps('START', 'TEACHER_LINK')).toBe(1000);
    expect(commissionBps('PRO', 'MARKETPLACE')).toBe(1200);
    expect(commissionBps('BUSINESS', 'TEACHER_LINK')).toBe(300);
  });
});

describe('splitSale', () => {
  it('350 000 so‘mlik kursni Start tarifida to‘g‘ri bo‘ladi', () => {
    const s = splitSale(350_000n, 2000);
    expect(s.commission).toBe(70_000n);
    expect(s.teacherShare).toBe(280_000n);
    expect(s.providerFee).toBe(7_000n);
  });

  it('yaxlitlashda komissiya + ustoz ulushi = summa', () => {
    const s = splitSale(333_333n, 1200);
    expect(s.commission + s.teacherShare).toBe(333_333n);
  });

  it('noto‘g‘ri kirishni rad etadi', () => {
    expect(() => splitSale(0n, 2000)).toThrow(RangeError);
    expect(() => splitSale(1000n, 10_001)).toThrow(RangeError);
  });
});

describe('saleEntries', () => {
  it('jurnal yig‘indisi 0 va hisoblar to‘g‘ri', () => {
    const lines = saleEntries(splitSale(350_000n, 2000));
    expect(lines.reduce((s, l) => s + l.amount, 0n)).toBe(0n);
    const by = Object.fromEntries(lines.map((l) => [l.account, l.amount]));
    expect(by.TEACHER_BALANCE).toBe(-280_000n);
    expect(by.PLATFORM_REVENUE).toBe(-70_000n);
    expect(by.PROVIDER_CLEARING).toBe(343_000n);
    expect(by.PROVIDER_FEE).toBe(7_000n);
  });
});

describe('walletSaleEntries', () => {
  it('hamyondan sotuv: yig‘indi 0, to‘lov tizimi komissiyasi yo‘q', async () => {
    const { walletSaleEntries } = await import('./sale-split.js');
    const lines = walletSaleEntries(splitSale(350_000n, 2000, 0));
    expect(lines.reduce((s, l) => s + l.amount, 0n)).toBe(0n);
    const by = Object.fromEntries(lines.map((l) => [l.account, l.amount]));
    expect(by.USER_WALLET).toBe(350_000n);
    expect(by.TEACHER_BALANCE).toBe(-280_000n);
    expect(by.PLATFORM_REVENUE).toBe(-70_000n);
    expect(lines).toHaveLength(3);
  });

  it('to‘lov tizimi komissiyasi bilan hisoblangan taqsimotni rad etadi', async () => {
    const { walletSaleEntries } = await import('./sale-split.js');
    expect(() => walletSaleEntries(splitSale(350_000n, 2000))).toThrow();
  });
});

describe('topUpEntries', () => {
  it('karta aktivi debet, hamyon kredit; yig‘indi 0', async () => {
    const { topUpEntries } = await import('./sale-split.js');
    const lines = topUpEntries(200_000n);
    expect(lines).toEqual([
      { account: 'PLATFORM_CASH', amount: 200_000n },
      { account: 'USER_WALLET', amount: -200_000n },
    ]);
    expect(() => topUpEntries(0n)).toThrow(RangeError);
  });
});

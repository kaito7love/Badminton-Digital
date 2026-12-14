import { describe, test, expect } from 'vitest';
import { resolveDiscount, cashChange, quickCash } from './checkoutMath';

describe('resolveDiscount (khớp backend)', () => {
  test('số tiền, không vượt tổng', () => {
    expect(resolveDiscount({ base: 150000, amount: 20000 })).toBe(20000);
    expect(resolveDiscount({ base: 150000, amount: 999999 })).toBe(150000);
    expect(resolveDiscount({ base: 150000, amount: -5 })).toBe(0);
    expect(resolveDiscount({ base: 150000, amount: '' })).toBe(0);
  });
  test('phần trăm, kẹp 100, làm tròn', () => {
    expect(resolveDiscount({ base: 135000, amount: 10, percent: true })).toBe(13500);
    expect(resolveDiscount({ base: 99999, amount: 15, percent: true })).toBe(15000);
    expect(resolveDiscount({ base: 100000, amount: 150, percent: true })).toBe(100000);
  });
});

describe('cashChange', () => {
  test('chưa nhập thì null, đủ thì thối, thiếu thì âm', () => {
    expect(cashChange(135000, '')).toBeNull();
    expect(cashChange(135000, 200000)).toBe(65000);
    expect(cashChange(135000, '135000')).toBe(0);
    expect(cashChange(135000, 100000)).toBe(-35000);
    expect(cashChange(135000, 'abc')).toBeNull();
  });
});

describe('quickCash', () => {
  test('đúng số + các mức làm tròn lên, không trùng', () => {
    expect(quickCash(135000)).toEqual([135000, 150000, 200000, 500000]);
    expect(quickCash(200000)).toEqual([200000, 500000]);
    expect(quickCash(22000)).toEqual([22000, 50000, 100000, 200000]);
    expect(quickCash(0)).toEqual([0]);
  });
});

import { describe, expect, test } from 'vitest';
import {
  CANCEL_REASON_MAX, canCancel, canCollectCash, checkCancelReason, isGatewayOrder, orderAmounts, orderSummary, paymentLabel, sortForCounter,
  variantLabel
} from './onlineOrdersView';

const line = (name, quantity, lineTotal) => ({ variantId: 1, quantity, lineTotal: String(lineTotal), variant: { product: { name } } });
const cashOrder = { id: 12, status: 'open', paymentMethod: 'cash', voucherDiscountAmount: '5000', lines: [line('Nước suối', 2, 20000), line('Khăn', 1, 15000)] };
const vnpayOrder = { id: 13, status: 'open', paymentMethod: 'transfer', lines: [line('Vợt', 1, 900000)], invoice: { totalAmount: '850000', payment: { provider: 'vnpay', status: 'pending' } } };
const bankOrder = { ...vnpayOrder, id: 14, invoice: { totalAmount: '900000', payment: { provider: null } } };

describe('cách trả tiền', () => {
  test('tiền mặt / VNPay / chuyển khoản', () => {
    expect(isGatewayOrder(cashOrder)).toBe(false);
    expect(paymentLabel(cashOrder)).toBe('Tiền mặt tại quầy');
    expect(isGatewayOrder(vnpayOrder)).toBe(true);
    expect(paymentLabel(vnpayOrder)).toBe('VNPay');
    expect(paymentLabel(bankOrder)).toBe('Chuyển khoản');
  });
});

describe('orderAmounts', () => {
  test('đơn tiền mặt: tổng dòng trừ voucher', () => {
    expect(orderAmounts(cashOrder)).toEqual({ subtotal: 35000, voucher: 5000, total: 30000 });
  });
  test('đơn đã có hoá đơn: số phải trả theo hoá đơn', () => {
    expect(orderAmounts(vnpayOrder).total).toBe(850000);
  });
  test('không âm, không có dòng thì 0', () => {
    expect(orderAmounts({ lines: [line('A', 1, 1000)], voucherDiscountAmount: 5000 }).total).toBe(0);
    expect(orderAmounts({})).toEqual({ subtotal: 0, voucher: 0, total: 0 });
  });
});

describe('nút nào hiện', () => {
  test('thu tiền mặt chỉ cho đơn tiền mặt đang mở; huỷ cho mọi đơn đang mở', () => {
    expect(canCollectCash(cashOrder)).toBe(true);
    expect(canCollectCash(vnpayOrder)).toBe(false);
    expect(canCollectCash({ ...cashOrder, status: 'paid' })).toBe(false);
    expect(canCancel(cashOrder)).toBe(true);
    expect(canCancel(vnpayOrder)).toBe(true);
    expect(canCancel({ ...cashOrder, status: 'cancelled' })).toBe(false);
  });
});

describe('checkCancelReason', () => {
  test('bắt buộc, cắt khoảng trắng, tối đa 255 ký tự', () => {
    expect(checkCancelReason(null)).toEqual({ error: 'Cần ghi lý do huỷ đơn.' });
    expect(checkCancelReason('   ')).toEqual({ error: 'Cần ghi lý do huỷ đơn.' });
    expect(checkCancelReason('  Khách không tới  ')).toEqual({ reason: 'Khách không tới' });
    expect(checkCancelReason('x'.repeat(CANCEL_REASON_MAX))).toEqual({ reason: 'x'.repeat(255) });
    expect(checkCancelReason('x'.repeat(256)).error).toMatch(/255/);
  });
});

describe('variantLabel', () => {
  test('cỡ · màu, bỏ trường trống', () => {
    expect(variantLabel({ size: 'M', color: 'Trắng' })).toBe('M · Trắng');
    expect(variantLabel({ size: null, color: 'Đen' })).toBe('Đen');
    expect(variantLabel(null)).toBe('');
  });
});

describe('orderSummary / sortForCounter', () => {
  test('tóm tắt đơn cho hộp xác nhận', () => {
    expect(orderSummary(cashOrder)).toBe('Đơn #12 · Nước suối x2, Khăn x1');
    expect(orderSummary({ id: 3, lines: [] })).toBe('Đơn #3');
  });
  test('đơn đặt trước xếp trước, không đổi mảng gốc', () => {
    const input = [{ id: 9 }, { id: 2 }, { id: 5 }];
    expect(sortForCounter(input).map((o) => o.id)).toEqual([2, 5, 9]);
    expect(input.map((o) => o.id)).toEqual([9, 2, 5]);
  });
});

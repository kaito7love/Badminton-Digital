import { describe, expect, test } from 'vitest';
import { gatewayMessage, isSafeGatewayUrl, queryToObject, returnState, shouldPollAgain } from './vnpayFlow';

describe('returnState', () => {
  test('chữ ký sai hoặc thiếu → invalid', () => {
    expect(returnState({ valid: false }).kind).toBe('invalid');
    expect(returnState(null).kind).toBe('invalid');
    expect(returnState(undefined).kind).toBe('invalid');
  });
  test('DB đã paid → paid, kèm mã đơn', () => {
    expect(returnState({ valid: true, paid: true, orderId: 7, gatewaySuccess: true })).toEqual({ kind: 'paid', orderId: 7 });
  });
  test('cổng báo thành công nhưng chưa paid → waiting (không tin tham số URL để tuyên bố đã trả)', () => {
    expect(returnState({ valid: true, paid: false, gatewaySuccess: true, orderId: 7 })).toEqual({ kind: 'waiting', orderId: 7 });
  });
  test('cổng báo thất bại → failed với câu giải thích theo mã', () => {
    expect(returnState({ valid: true, paid: false, gatewaySuccess: false, gatewayCode: '24', orderId: 7 })).toEqual({ kind: 'failed', orderId: 7, message: 'Bạn đã huỷ giao dịch.' });
  });
  test('mã lạ → câu chung', () => {
    expect(gatewayMessage('99')).toBe('Giao dịch không thành công.');
    expect(gatewayMessage(undefined)).toBe('Giao dịch không thành công.');
  });
});

describe('returnState — lệ phí thi đấu (kế hoạch 59)', () => {
  const base = { valid: true, gatewaySuccess: true, competitionFeeId: 9 };
  test('đã trả và chỗ đã xác nhận → paid (không có orderId)', () => {
    expect(returnState({ ...base, paid: true, competitionFeeStatus: 'confirmed' })).toEqual({ kind: 'paid', feeId: 9, feeStatus: 'confirmed' });
  });
  test('đã trả nhưng chưa xác nhận chỗ (service tạm ngưng) → waiting, tiếp tục hỏi lại', () => {
    const state = returnState({ ...base, paid: true, competitionFeeStatus: 'paid' });
    expect(state).toEqual({ kind: 'waiting', feeId: 9, feeStatus: 'paid' });
    expect(shouldPollAgain(state, 0)).toBe(true);
  });
  test('đã trả nhưng không giữ được chỗ → unconfirmed (nói rõ liên hệ quầy hoàn tiền, không hỏi lại)', () => {
    const state = returnState({ ...base, paid: true, competitionFeeStatus: 'paid_unconfirmed' });
    expect(state.kind).toBe('unconfirmed');
    expect(shouldPollAgain(state, 0)).toBe(false);
  });
  test('cổng báo thành công mà IPN chưa tới → waiting; cổng báo lỗi → failed', () => {
    expect(returnState({ ...base, paid: false, competitionFeeStatus: 'pending' }).kind).toBe('waiting');
    expect(returnState({ valid: true, competitionFeeId: 9, paid: false, gatewaySuccess: false, gatewayCode: '24', competitionFeeStatus: 'pending' })).toEqual({ kind: 'failed', feeId: 9, feeStatus: 'pending', message: 'Bạn đã huỷ giao dịch.' });
  });
});

describe('shouldPollAgain', () => {
  test('chỉ hỏi lại khi waiting và chưa quá 10 lần', () => {
    expect(shouldPollAgain({ kind: 'waiting' }, 0)).toBe(true);
    expect(shouldPollAgain({ kind: 'waiting' }, 9)).toBe(true);
    expect(shouldPollAgain({ kind: 'waiting' }, 10)).toBe(false);
    expect(shouldPollAgain({ kind: 'paid' }, 0)).toBe(false);
    expect(shouldPollAgain({ kind: 'failed' }, 0)).toBe(false);
  });
});

describe('queryToObject', () => {
  test('giải mã đúng, kể cả "+" và %-escape', () => {
    expect(queryToObject('?vnp_OrderInfo=Thanh+toan+BD-1&vnp_Amount=15000000&x=%E2%82%AB')).toEqual({ vnp_OrderInfo: 'Thanh toan BD-1', vnp_Amount: '15000000', x: '₫' });
    expect(queryToObject('')).toEqual({});
    expect(queryToObject(undefined)).toEqual({});
  });
});

describe('isSafeGatewayUrl', () => {
  test.each([
    ['https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?a=1', true],
    ['https://pay.vnpayment.vn/x', true],
    ['http://sandbox.vnpayment.vn/x', false],
    ['https://vnpayment.vn.evil.com/x', false],
    ['https://evilvnpayment.vn/x', false],
    ['javascript:alert(1)', false],
    ['không phải url', false],
    [undefined, false]
  ])('%s → %s', (url, expected) => expect(isSafeGatewayUrl(url)).toBe(expected));
});

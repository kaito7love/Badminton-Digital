import { describe, expect, test } from 'vitest';
import { PAYMENT_LOCKED_TEXT, paymentLocked, countdownText, feeStatusInfo, holdBanner, holdRemainingMs, myFeeNotices, payableHold, pendingFeeFor, safePaymentUrl } from './holdPay';

const NOW = Date.parse('2026-11-22T10:00:00Z');
const at = (ms) => new Date(NOW + ms).toISOString();

describe('đếm ngược giữ chỗ', () => {
  test('holdRemainingMs: còn bao nhiêu; quá hạn hoặc hỏng → 0', () => {
    expect(holdRemainingMs(at(90000), NOW)).toBe(90000);
    expect(holdRemainingMs(at(-1), NOW)).toBe(0);
    expect(holdRemainingMs('khong phai ngay', NOW)).toBe(0);
    expect(holdRemainingMs(undefined, NOW)).toBe(0);
  });
  test('countdownText: mm:ss, làm tròn lên giây, không âm', () => {
    expect(countdownText(125000)).toBe('02:05');
    expect(countdownText(900000)).toBe('15:00');
    expect(countdownText(300)).toBe('00:01');
    expect(countdownText(0)).toBe('00:00');
    expect(countdownText(-5000)).toBe('00:00');
  });
});

describe('giữ chỗ của chính mình', () => {
  const hold = (over = {}) => ({ id: 'h', seats: 1, amount: 50000, expiresAt: at(60000), isOwner: true, ...over });
  test('payableHold: chỉ chủ giữ chỗ còn hạn mới phải trả', () => {
    expect(payableHold(hold(), NOW)).not.toBeNull();
    expect(payableHold(hold({ isOwner: false }), NOW)).toBeNull();
    expect(payableHold(hold({ expiresAt: at(-1000) }), NOW)).toBeNull();
    expect(payableHold(null, NOW)).toBeNull();
    expect(payableHold(undefined, NOW)).toBeNull();
  });
  test('holdBanner: câu hiển thị theo thời gian còn lại', () => {
    expect(holdBanner(hold(), NOW).text).toContain('01:00');
    expect(holdBanner(hold({ expiresAt: at(-1) }), NOW).text).toContain('hết hạn');
  });
});

describe('pendingFeeFor', () => {
  const fees = [
    { id: 5, kind: 'tournament', targetId: 't1', status: 'confirmed', expiresAt: at(60000) },
    { id: 4, kind: 'tournament', targetId: 't2', status: 'pending', expiresAt: at(60000) },
    { id: 3, kind: 'session', targetId: 't1', status: 'pending', expiresAt: at(60000) },
    { id: 2, kind: 'tournament', targetId: 't1', status: 'pending', expiresAt: at(-1) },
    { id: 1, kind: 'tournament', targetId: 't1', status: 'pending', expiresAt: at(60000) }
  ];
  test('chọn khoản đang chờ trả, còn hạn, đúng loại và đúng giải / buổi', () => {
    expect(pendingFeeFor(fees, 'tournament', 't1', NOW).id).toBe(1);
    expect(pendingFeeFor(fees, 'session', 't1', NOW).id).toBe(3);
    expect(pendingFeeFor(fees, 'tournament', 'khac', NOW)).toBeNull();
    expect(pendingFeeFor(null, 'tournament', 't1', NOW)).toBeNull();
  });
});

describe('liên kết cổng và nhãn trạng thái', () => {
  test('safePaymentUrl: chỉ https tới vnpayment.vn', () => {
    expect(safePaymentUrl('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?x=1')).not.toBeNull();
    expect(safePaymentUrl('http://sandbox.vnpayment.vn/x')).toBeNull();
    expect(safePaymentUrl('https://evil.example.com/vnpayment.vn')).toBeNull();
    expect(safePaymentUrl('javascript:alert(1)')).toBeNull();
    expect(safePaymentUrl(null)).toBeNull();
  });
  test('feeStatusInfo: mọi trạng thái đều có nhãn; trạng thái lạ không làm hỏng', () => {
    for (const s of ['pending', 'paid', 'confirmed', 'paid_unconfirmed', 'expired', 'cancelled']) expect(feeStatusInfo(s).text.length).toBeGreaterThan(3);
    expect(feeStatusInfo('paid_unconfirmed').text).toMatch(/hoàn tiền/);
    expect(feeStatusInfo('xyz')).toEqual({ tone: 'slate', text: 'xyz' });
  });
});

describe('myFeeNotices — trang Giải của tôi', () => {
  const now = Date.parse('2026-11-23T10:00:00Z');
  const fee = (id, status, minutes = 10) => ({ id, status, kind: 'tournament', targetId: 't', expiresAt: new Date(now + minutes * 60000).toISOString() });
  test('chia đúng nhóm; khoản pending quá hạn, đã xác nhận, huỷ, hết hạn bị bỏ', () => {
    const n = myFeeNotices([fee(1, 'pending'), fee(2, 'pending', -1), fee(3, 'paid'), fee(4, 'paid_unconfirmed', -30), fee(5, 'confirmed'), fee(6, 'cancelled'), fee(7, 'expired')], now);
    expect(n.pending.map((f) => f.id)).toEqual([1]);
    expect(n.processing.map((f) => f.id)).toEqual([3]);
    expect(n.unconfirmed.map((f) => f.id)).toEqual([4]); // đã nhận tiền thì luôn hiện, dù quá hạn giữ chỗ
  });
  test('đầu vào hỏng không làm sập trang', () => {
    for (const bad of [undefined, null, {}, 'x']) expect(myFeeNotices(bad, now)).toEqual({ pending: [], processing: [], unconfirmed: [] });
  });
});

describe('paymentLocked — cổng thanh toán tắt', () => {
  test('chỉ khoá khi có phí VÀ cổng tắt rõ ràng', () => {
    expect(paymentLocked(50000, false)).toBe(true);
    expect(paymentLocked(50000, true)).toBe(false);
    expect(paymentLocked(50000, undefined)).toBe(false);
    expect(paymentLocked(0, false)).toBe(false);
    expect(paymentLocked('abc', false)).toBe(false);
  });
  test('lời giải thích dẫn khách tới quầy', () => {
    expect(PAYMENT_LOCKED_TEXT).toContain('quầy');
  });
});

import { describe, expect, test } from 'vitest';
import {
  DEFAULTS, toForm, validateHours, validateBooking, validateNotification, validateDiscount,
  hoursBody, bookingBody, notificationBody, discountBody, isDirty, stricterExpiryWarning, legacyPeakOverride
} from './settingsForm';

describe('toForm', () => {
  test('setting trống → mặc định của backend', () => {
    const f = toForm({});
    expect(f.hours).toEqual(DEFAULTS.hours);
    expect(f.booking).toEqual({ maxActivePerCustomer: '5', pendingExpiryHours: '24', pendingExpireBeforeStartMinutes: '60' });
    expect(f.notification).toEqual({ email: true, reminderMinutes: '120' });
    expect(f.discount.employeeMaxPercent).toBe('10');
  });
  test('đọc giá trị đã lưu, 0 được giữ là 0, email=false được giữ', () => {
    const f = toForm({
      operating_hours: { open: '06:00:00', close: '22:00', peak_start: '18:00', peak_end: '21:00' },
      booking_policy: { maxActivePerCustomer: 0, pendingExpiryHours: 0, pendingExpireBeforeStartMinutes: 30 },
      notification_policy: { email: false, reminderMinutes: 0 },
      discount_policy: { employeeMaxPercent: 0 }
    });
    expect(f.hours.open).toBe('06:00');
    expect(f.booking.maxActivePerCustomer).toBe('0');
    expect(f.notification).toEqual({ email: false, reminderMinutes: '0' });
    expect(f.discount.employeeMaxPercent).toBe('0');
  });
  test('operating_hours dạng mảng cũ hoặc rác → mặc định, không vỡ', () => {
    expect(toForm({ operating_hours: [{ day: 'x', open: '09:00', close: '10:00' }] }).hours).toEqual(DEFAULTS.hours);
    expect(toForm({ booking_policy: { maxActivePerCustomer: 'abc', pendingExpiryHours: -1 } }).booking.maxActivePerCustomer).toBe('5');
  });
});

describe('validate*', () => {
  const ok = DEFAULTS.hours;
  test('giờ hợp lệ', () => expect(validateHours(ok)).toBeNull());
  test.each([
    [{ ...ok, open: '23:00', close: '05:00' }, 'sau giờ mở'],
    [{ ...ok, peakStart: '21:00', peakEnd: '17:00' }, 'sau giờ bắt đầu'],
    [{ ...ok, peakStart: '04:00' }, 'trong giờ mở cửa'],
    [{ ...ok, peakEnd: '23:30' }, 'trong giờ mở cửa'],
    [{ ...ok, open: '' }, 'đủ bốn']
  ])('lỗi giờ %#', (f, part) => expect(validateHours(f)).toContain(part));
  test('chính sách đặt sân', () => {
    expect(validateBooking({ maxActivePerCustomer: '0', pendingExpiryHours: '0', pendingExpireBeforeStartMinutes: '1440' })).toBeNull();
    expect(validateBooking({ maxActivePerCustomer: '1001', pendingExpiryHours: '1', pendingExpireBeforeStartMinutes: '1' })).not.toBeNull();
    expect(validateBooking({ maxActivePerCustomer: '1.5', pendingExpiryHours: '1', pendingExpireBeforeStartMinutes: '1' })).not.toBeNull();
    expect(validateBooking({ maxActivePerCustomer: '', pendingExpiryHours: '1', pendingExpireBeforeStartMinutes: '1' })).not.toBeNull();
  });
  test('thông báo và giảm giá', () => {
    expect(validateNotification({ reminderMinutes: '0' })).toBeNull();
    expect(validateNotification({ reminderMinutes: '-5' })).not.toBeNull();
    expect(validateDiscount({ employeeMaxPercent: '12.5' })).toBeNull();
    expect(validateDiscount({ employeeMaxPercent: '101' })).not.toBeNull();
    expect(validateDiscount({ employeeMaxPercent: '' })).not.toBeNull();
  });
});

describe('body', () => {
  test('giờ mở cửa giữ khoá lạ, bỏ dạng mảng', () => {
    const f = toForm({}).hours;
    expect(hoursBody(f, { open: '1', extra: 'giữ' })).toEqual({ extra: 'giữ', open: '05:00', close: '23:00', peak_start: '17:00', peak_end: '21:00' });
    expect(Object.keys(hoursBody(f, [{ day: 'x' }])).sort()).toEqual(['close', 'open', 'peak_end', 'peak_start']);
  });
  test('các body là số thật, đúng kiểu validator backend', () => {
    expect(bookingBody({ maxActivePerCustomer: '3', pendingExpiryHours: '12', pendingExpireBeforeStartMinutes: '30' })).toEqual({ maxActivePerCustomer: 3, pendingExpiryHours: 12, pendingExpireBeforeStartMinutes: 30 });
    expect(notificationBody({ email: false, reminderMinutes: '0' })).toEqual({ email: false, reminderMinutes: 0 });
    expect(discountBody({ employeeMaxPercent: '7.5' })).toEqual({ employeeMaxPercent: 7.5 });
  });
});

describe('isDirty / cảnh báo', () => {
  test('isDirty', () => { expect(isDirty({ a: 1 }, { a: 1 })).toBe(false); expect(isDirty({ a: 1 }, { a: 2 })).toBe(true); });
  const base = { pendingExpiryHours: '24', pendingExpireBeforeStartMinutes: '60' };
  test('chặt hơn → cảnh báo', () => {
    expect(stricterExpiryWarning(base, { ...base, pendingExpiryHours: '2' })).toContain('lần quét kế tiếp');
    expect(stricterExpiryWarning({ ...base, pendingExpiryHours: '0' }, { ...base, pendingExpiryHours: '24' })).not.toBeNull();
    expect(stricterExpiryWarning(base, { ...base, pendingExpireBeforeStartMinutes: '120' })).not.toBeNull();
  });
  test('nới lỏng hoặc tắt → không cảnh báo', () => {
    expect(stricterExpiryWarning(base, { ...base, pendingExpiryHours: '48' })).toBeNull();
    expect(stricterExpiryWarning(base, { ...base, pendingExpiryHours: '0' })).toBeNull();
    expect(stricterExpiryWarning(base, { ...base, pendingExpireBeforeStartMinutes: '30' })).toBeNull();
  });
  test('pricing kiểu cũ có giờ cao điểm', () => {
    expect(legacyPeakOverride({ pricing: { peakStartHour: 17 } })).toBe(true);
    expect(legacyPeakOverride({ pricing: { peakPricePerHour: 1 } })).toBe(false);
    expect(legacyPeakOverride({})).toBe(false);
  });
});

// Kế hoạch 43 — nội dung thông báo cho khách. Hàm thuần, không cần DB.
const { TYPES, slotLabel, buildNotification, normalizeNotificationPolicy } = require('../src/utils/notificationMessages');

const booking = { courtName: 'Sân số 1 (Thường)', bookingDate: '2026-10-16', startTime: '19:00:00', endTime: '20:00:00' };

describe('buildNotification', () => {
  test('slotLabel: tên sân · dd/mm/yyyy · HH:mm–HH:mm', () => {
    expect(slotLabel(booking)).toBe('Sân số 1 (Thường) · 16/10/2026 · 19:00–20:00');
    expect(slotLabel({ ...booking, bookingDate: '2026-10-16T00:00:00.000Z' })).toContain('16/10/2026');
  });

  test.each([
    [TYPES.CONFIRMED, /xác nhận/],
    [TYPES.EXPIRED, /chưa được xác nhận kịp thời/],
    [TYPES.CANCELLED_BY_STAFF, /cửa hàng huỷ/],
    [TYPES.RESCHEDULED, /đã được đổi/]
  ])('%s có tiêu đề + nội dung chứa khung giờ', (type, pattern) => {
    const { title, body } = buildNotification(type, booking);
    expect(title.length).toBeGreaterThan(5);
    expect(`${title} ${body}`).toMatch(pattern);
    expect(body).toContain('16/10/2026 · 19:00–20:00');
    expect(title.length).toBeLessThanOrEqual(160);
    expect(body.length).toBeLessThanOrEqual(500);
  });

  test('đổi lịch nêu cả khung cũ và khung mới', () => {
    const previous = { ...booking, courtName: 'Sân số 2', startTime: '08:00:00', endTime: '09:00:00' };
    const { body } = buildNotification(TYPES.RESCHEDULED, booking, { previous });
    expect(body).toContain('Sân số 2 · 16/10/2026 · 08:00–09:00');
    expect(body).toContain('Sân số 1 (Thường) · 16/10/2026 · 19:00–20:00');
  });

  test('loại lạ → ném lỗi (không âm thầm tạo thông báo rỗng)', () => {
    expect(() => buildNotification('booking.hack', booking)).toThrow();
  });
});

describe('normalizeNotificationPolicy', () => {
  test('mặc định bật; chỉ tắt khi false rõ ràng', () => {
    expect(normalizeNotificationPolicy(undefined)).toMatchObject({ email: true });
    expect(normalizeNotificationPolicy({})).toMatchObject({ email: true });
    expect(normalizeNotificationPolicy({ email: false })).toMatchObject({ email: false });
    expect(normalizeNotificationPolicy({ email: 'false' })).toMatchObject({ email: false });
    expect(normalizeNotificationPolicy({ email: 'yes' })).toMatchObject({ email: true });
  });
});

// Kế hoạch 71 · E3 — quầy huỷ đơn hàng online.
describe('buildOrderNotification', () => {
  const { buildOrderNotification } = require('../src/utils/notificationMessages');

  test('ORDER_CANCELLED_BY_STAFF: chỉ có số đơn, không lý do / tên nhân viên', () => {
    expect(TYPES.ORDER_CANCELLED_BY_STAFF).toBe('order.cancelled_by_staff');
    const { title, body } = buildOrderNotification(TYPES.ORDER_CANCELLED_BY_STAFF, { id: 42, reason: 'Khách bom hàng', cancelledBy: 'Nhân viên A' });
    expect(title).toBe('Cửa hàng đã huỷ đơn hàng');
    expect(body).toContain('Đơn #42');
    expect(body).not.toMatch(/bom hàng|Nhân viên A/);
    expect(title.length).toBeLessThanOrEqual(160);
    expect(body.length).toBeLessThanOrEqual(500);
  });

  test('loại lạ → ném lỗi', () => {
    expect(() => buildOrderNotification('order.unknown', { id: 1 })).toThrow();
    expect(() => buildOrderNotification(TYPES.CONFIRMED, { id: 1 })).toThrow();
  });
});

// Kế hoạch 51 — nhắc lịch trước giờ chơi. Hàm thuần, không cần DB.
const { isReminderDue, normalizeReminderMinutes, DEFAULT_REMINDER_MINUTES } = require('../src/utils/reminderPolicy');
const { normalizeNotificationPolicy, buildNotification, TYPES } = require('../src/utils/notificationMessages');

// Lịch 19:00 ngày 2026-11-20 giờ Việt Nam = 12:00 UTC.
const booking = { bookingDate: '2026-11-20', startTime: '19:00:00', createdAt: '2026-11-18T01:00:00.000Z', reminderSentAt: null };
const at = (iso) => new Date(iso);
const due = (now, extra = {}, minutes = 120) =>
  isReminderDue({ booking: { ...booking, ...extra }, now: at(now), timezone: 'Asia/Ho_Chi_Minh', minutes });

describe('isReminderDue', () => {
  test('trước cửa sổ nhắc thì chưa', () => expect(due('2026-11-20T09:59:00Z')).toBe(false));
  test('đúng lúc bắt đầu cửa sổ (start − 120 phút = 10:00 UTC) thì nhắc', () => expect(due('2026-11-20T10:00:00Z')).toBe(true));
  test('trong cửa sổ thì nhắc', () => expect(due('2026-11-20T11:30:00Z')).toBe(true));
  test('đã tới giờ bắt đầu thì không nhắc nữa', () => expect(due('2026-11-20T12:00:00Z')).toBe(false));
  test('đã nhắc rồi thì không nhắc lại', () => expect(due('2026-11-20T11:00:00Z', { reminderSentAt: '2026-11-20T10:02:00Z' })).toBe(false));
  test('0 phút = tắt nhắc lịch', () => expect(due('2026-11-20T11:00:00Z', {}, 0)).toBe(false));
  test('khách vừa đặt ngay trong cửa sổ thì không nhắc thừa', () => {
    expect(due('2026-11-20T11:00:00Z', { createdAt: '2026-11-20T10:30:00Z' })).toBe(false);
  });
  test('đặt đúng lúc bắt đầu cửa sổ vẫn được nhắc', () => {
    expect(due('2026-11-20T11:00:00Z', { createdAt: '2026-11-20T10:00:00Z' })).toBe(true);
  });
  test('múi giờ chi nhánh quyết định: cùng lịch 19:00 nhưng chi nhánh ở UTC thì giờ nhắc khác', () => {
    const utc = (now) => isReminderDue({ booking, now: at(now), timezone: 'UTC', minutes: 120 });
    expect(utc('2026-11-20T11:00:00Z')).toBe(false); // 19:00 UTC mới là giờ chơi → cửa sổ 17:00–19:00 UTC
    expect(utc('2026-11-20T17:30:00Z')).toBe(true);
  });
  test('lịch qua nửa đêm: 00:30 sáng hôm sau, nhắc từ 22:30 hôm trước', () => {
    const b = { ...booking, bookingDate: '2026-11-21', startTime: '00:30:00' }; // 17:30 UTC ngày 20
    expect(isReminderDue({ booking: b, now: at('2026-11-20T15:30:00Z'), timezone: 'Asia/Ho_Chi_Minh', minutes: 120 })).toBe(true);
    expect(isReminderDue({ booking: b, now: at('2026-11-20T15:29:00Z'), timezone: 'Asia/Ho_Chi_Minh', minutes: 120 })).toBe(false);
  });
});

describe('normalizeReminderMinutes', () => {
  test.each([[undefined], [null], [''], ['abc'], [-1], [1441], [1.5]])('%p → mặc định', (v) => {
    expect(normalizeReminderMinutes(v)).toBe(DEFAULT_REMINDER_MINUTES);
  });
  test.each([[0, 0], ['60', 60], [1440, 1440], [120, 120]])('%p → %p', (v, out) => expect(normalizeReminderMinutes(v)).toBe(out));
});

describe('notification_policy và nội dung nhắc', () => {
  test('mặc định: bật email, nhắc trước 120 phút', () => {
    expect(normalizeNotificationPolicy(undefined)).toEqual({ email: true, reminderMinutes: 120 });
    expect(normalizeNotificationPolicy({ email: false, reminderMinutes: 0 })).toEqual({ email: false, reminderMinutes: 0 });
  });
  test('nội dung nhắc chỉ có tên sân + ngày + giờ', () => {
    const { title, body } = buildNotification(TYPES.REMINDER, { courtName: 'Sân số 1', bookingDate: '2026-11-20', startTime: '19:00:00', endTime: '20:00:00' });
    expect(title).toBe('Sắp tới giờ chơi');
    expect(body).toBe('Sân số 1 · 20/11/2026 · 19:00–20:00 sắp bắt đầu. Hẹn gặp bạn tại sân!');
  });
});

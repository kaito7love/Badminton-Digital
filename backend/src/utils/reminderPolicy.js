// Nhắc lịch trước giờ chơi (kế hoạch 51). Hàm thuần, không đọc DB.
//
// Một lịch được nhắc khi:  start − reminderMinutes ≤ now < start  (theo múi giờ CHI NHÁNH),
// chưa từng được nhắc, và khách KHÔNG vừa mới đặt trong chính khoảng đó (khi ấy khách đang cầm lịch trên tay,
// nhắc ngay là thừa).
const { zonedTimeToUtc, DEFAULT_TIMEZONE } = require('./dateTime');

const DEFAULT_REMINDER_MINUTES = 120;
const MAX_REMINDER_MINUTES = 1440;

/** Chuẩn hoá số phút nhắc trước: số nguyên 0–1440, sai/thiếu → 120; 0 = tắt. */
const normalizeReminderMinutes = (value) => {
  if (value === undefined || value === null || value === '') return DEFAULT_REMINDER_MINUTES;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= MAX_REMINDER_MINUTES ? n : DEFAULT_REMINDER_MINUTES;
};

const startAtOf = ({ bookingDate, startTime }, timezone) => {
  const [year, month, day] = String(bookingDate).slice(0, 10).split('-').map(Number);
  const [hour, minute, second] = String(startTime).split(':').map(Number);
  return zonedTimeToUtc(year, month, day, hour || 0, minute || 0, second || 0, timezone || DEFAULT_TIMEZONE);
};

/**
 * @param {{ bookingDate, startTime, createdAt?, reminderSentAt? }} booking
 * @returns {boolean}
 */
const isReminderDue = ({ booking, now = new Date(), timezone = DEFAULT_TIMEZONE, minutes = DEFAULT_REMINDER_MINUTES }) => {
  if (!(minutes > 0) || booking.reminderSentAt) return false;
  const startAt = startAtOf(booking, timezone);
  const remindAt = new Date(startAt.getTime() - minutes * 60 * 1000);
  if (now.getTime() < remindAt.getTime() || now.getTime() >= startAt.getTime()) return false;
  if (booking.createdAt && new Date(booking.createdAt).getTime() > remindAt.getTime()) return false;
  return true;
};

module.exports = { DEFAULT_REMINDER_MINUTES, MAX_REMINDER_MINUTES, normalizeReminderMinutes, startAtOf, isReminderDue };

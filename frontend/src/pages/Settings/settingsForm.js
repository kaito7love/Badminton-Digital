// Logic thuần của trang Cài đặt (kế hoạch 62): setting đã lưu → giá trị ô nhập, ô nhập → body gửi lên,
// kiểm tra trùng luật backend (validations/settingValidation.js), phát hiện thay đổi, cảnh báo khi chính sách chặt hơn.

export const DEFAULTS = Object.freeze({
  hours: { open: '05:00', close: '23:00', peakStart: '17:00', peakEnd: '21:00' },
  booking: { maxActivePerCustomer: 5, pendingExpiryHours: 24, pendingExpireBeforeStartMinutes: 60 },
  notification: { email: true, reminderMinutes: 120 },
  discount: { employeeMaxPercent: 10 }
});

const HHMM = /^([01]\d|2[0-3]):[0-5]\d/;
const hhmm = (v, fallback) => (HHMM.test(String(v ?? '')) ? String(v).slice(0, 5) : fallback);
const toMin = (v) => { const m = /^(\d{2}):(\d{2})/.exec(String(v ?? '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const intOr = (v, fallback) => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isInteger(n) && n >= 0 ? n : fallback; };

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** Setting trả từ GET /settings → giá trị các ô (chuỗi cho ô nhập số). */
export function toForm(settings) {
  const h = asObject(settings?.operating_hours);
  const b = asObject(settings?.booking_policy);
  const n = asObject(settings?.notification_policy);
  const d = asObject(settings?.discount_policy);
  const pct = d.employeeMaxPercent;
  return {
    hours: {
      open: hhmm(h.open, DEFAULTS.hours.open),
      close: hhmm(h.close, DEFAULTS.hours.close),
      peakStart: hhmm(h.peak_start, DEFAULTS.hours.peakStart),
      peakEnd: hhmm(h.peak_end, DEFAULTS.hours.peakEnd)
    },
    booking: {
      maxActivePerCustomer: String(intOr(b.maxActivePerCustomer, DEFAULTS.booking.maxActivePerCustomer)),
      pendingExpiryHours: String(intOr(b.pendingExpiryHours, DEFAULTS.booking.pendingExpiryHours)),
      pendingExpireBeforeStartMinutes: String(intOr(b.pendingExpireBeforeStartMinutes, DEFAULTS.booking.pendingExpireBeforeStartMinutes))
    },
    notification: {
      email: n.email !== false,
      reminderMinutes: String(intOr(n.reminderMinutes, DEFAULTS.notification.reminderMinutes))
    },
    discount: {
      employeeMaxPercent: String(pct !== null && pct !== '' && pct !== undefined && Number.isFinite(Number(pct)) ? Number(pct) : DEFAULTS.discount.employeeMaxPercent)
    }
  };
}

const isIntIn = (v, min, max) => { const n = Number(v); return String(v).trim() !== '' && Number.isInteger(n) && n >= min && n <= max; };

/** Mỗi hàm trả câu lỗi (tiếng Việt, cùng nghĩa với backend) hoặc null. */
export function validateHours(f) {
  const o = toMin(f.open); const c = toMin(f.close); const ps = toMin(f.peakStart); const pe = toMin(f.peakEnd);
  if ([o, c, ps, pe].some((m) => m === null)) return 'Nhập đủ bốn mốc giờ.';
  if (c <= o) return 'Giờ đóng cửa phải sau giờ mở cửa.';
  if (pe <= ps) return 'Giờ kết thúc cao điểm phải sau giờ bắt đầu cao điểm.';
  if (ps < o || pe > c) return 'Giờ cao điểm phải nằm trong giờ mở cửa.';
  return null;
}
export function validateBooking(f) {
  if (!isIntIn(f.maxActivePerCustomer, 0, 1000)) return 'Số lịch tối đa mỗi khách phải là số nguyên từ 0 đến 1000.';
  if (!isIntIn(f.pendingExpiryHours, 0, 1440)) return 'Số giờ tự huỷ phải là số nguyên từ 0 đến 1440.';
  if (!isIntIn(f.pendingExpireBeforeStartMinutes, 0, 1440)) return 'Số phút trước giờ chơi phải là số nguyên từ 0 đến 1440.';
  return null;
}
export function validateNotification(f) {
  return isIntIn(f.reminderMinutes, 0, 1440) ? null : 'Số phút nhắc phải là số nguyên từ 0 đến 1440.';
}
export function validateDiscount(f) {
  const n = Number(f.employeeMaxPercent);
  return String(f.employeeMaxPercent).trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100 ? null : 'Mức giảm giá tay tối đa phải là số từ 0 đến 100.';
}

/** Body cho PUT /settings. Giờ mở cửa giữ nguyên các khoá lạ đang có trong setting (dạng mảng cũ thì bỏ). */
export function hoursBody(f, stored) {
  return { ...asObject(stored), open: f.open, close: f.close, peak_start: f.peakStart, peak_end: f.peakEnd };
}
export function bookingBody(f) {
  return {
    maxActivePerCustomer: Number(f.maxActivePerCustomer),
    pendingExpiryHours: Number(f.pendingExpiryHours),
    pendingExpireBeforeStartMinutes: Number(f.pendingExpireBeforeStartMinutes)
  };
}
export function notificationBody(f) { return { email: !!f.email, reminderMinutes: Number(f.reminderMinutes) }; }
export function discountBody(f) { return { employeeMaxPercent: Number(f.employeeMaxPercent) }; }

export const isDirty = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

/**
 * Chính sách tự huỷ chỉ chặt hơn khi số giờ giữ GIẢM (kể cả bật từ 0) hoặc khoảng "trước giờ chơi" TĂNG:
 * tác vụ quét 5 phút áp luôn cho lịch `pending` đã có và có thể huỷ hàng loạt. Trả câu cảnh báo hoặc null.
 */
export function stricterExpiryWarning(saved, next) {
  const oldH = Number(saved.pendingExpiryHours); const newH = Number(next.pendingExpiryHours);
  const oldM = Number(saved.pendingExpireBeforeStartMinutes); const newM = Number(next.pendingExpireBeforeStartMinutes);
  const hoursStricter = newH > 0 && (oldH === 0 || newH < oldH);
  const minutesStricter = newM > oldM && newH > 0;
  if (!hoursStricter && !minutesStricter) return null;
  return 'Quy tắc mới áp dụng cả cho các lịch đang chờ duyệt: ở lần quét kế tiếp (tối đa 5 phút), mọi lịch của khách đã quá hạn theo quy tắc mới sẽ bị huỷ ngay.';
}

/** Setting `pricing` kiểu cũ còn giờ cao điểm sẽ đè lên giờ ở thẻ này (SettingService.getPeakHours). */
export function legacyPeakOverride(settings) {
  const p = asObject(settings?.pricing);
  return ['peakStartHour', 'peakStartTime', 'peakEndHour', 'peakEndTime'].some((k) => p[k] !== undefined && p[k] !== null && p[k] !== '');
}

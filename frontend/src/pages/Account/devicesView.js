// Logic thuần cho thẻ "Thiết bị đăng nhập" (kế hoạch 55, M1) — tách ra để test không cần DOM.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước"; thiếu/sai → "—". `now` truyền vào để test ổn định. */
export function lastSeenText(value, now = Date.now()) {
  const time = new Date(value).getTime();
  if (!value || Number.isNaN(time)) return '—';
  const diff = Math.max(0, now - time);
  if (diff < MINUTE) return 'Vừa xong';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} phút trước`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} giờ trước`;
  return `${Math.floor(diff / DAY)} ngày trước`;
}

/** Thiết bị này lên đầu, còn lại giữ thứ tự server (mới dùng gần nhất trước). */
export function orderSessions(list) {
  const sessions = Array.isArray(list) ? list : [];
  return [...sessions.filter((s) => s.current), ...sessions.filter((s) => !s.current)];
}

export const otherSessionsCount = (list) => (Array.isArray(list) ? list.filter((s) => !s.current).length : 0);

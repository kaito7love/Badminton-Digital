// Logic thuần cho chuông thông báo của nhân sự (kế hoạch 44, phần B) — không đụng DOM/axios nên test được bằng Vitest.

/** Sự kiện cửa sổ: trang /inbox vừa đánh dấu đã đọc → chuông ở thanh bên hỏi lại ngay. */
export const INBOX_CHANGED_EVENT = 'bd:inbox-changed';

export const GROUPS = Object.freeze([
  { value: '', label: 'Tất cả' },
  { value: 'booking', label: 'Đặt sân' },
  { value: 'order', label: 'Đơn hàng' },
  { value: 'payment', label: 'Thanh toán' },
  { value: 'stock', label: 'Kho' },
  { value: 'staff', label: 'Nhân viên' },
  { value: 'security', label: 'Bảo mật' }
]);

const ICONS = { booking: '🏸', order: '🛍️', payment: '💳', stock: '📦', staff: '👥', security: '🛡️' };
export const groupIcon = (group) => ICONS[group] || '🔔';
export const groupLabel = (group) => GROUPS.find((g) => g.value === group)?.label || 'Khác';

/** Nhãn đọc cho trình đọc màn hình: "Thông báo, 3 chưa đọc". */
export const inboxLabel = (count) => {
  const n = Number(count) || 0;
  return n > 0 ? `Thông báo, ${n} chưa đọc` : 'Thông báo';
};

/** Chữ trong chấm đỏ: rỗng khi 0, "99+" khi nhiều. */
export const badge = (count) => {
  const n = Number(count) || 0;
  if (n <= 0) return '';
  return n > 99 ? '99+' : String(n);
};

/** Đánh dấu đọc hết một cách lạc quan (trước khi server trả lời). */
export const applyReadAll = (state) => ({ items: (state.items || []).map((i) => ({ ...i, unread: false })), unreadCount: 0 });

/** Liên kết an toàn để điều hướng nội bộ: chỉ nhận đường dẫn tương đối bắt đầu bằng một dấu `/`. */
export const safeLink = (link) => (typeof link === 'string' && /^\/(?!\/)/.test(link) ? link : '/inbox');

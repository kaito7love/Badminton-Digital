/**
 * Chữ viết tắt tên cho ô avatar (kế hoạch 80): chữ đầu của từ đầu + từ cuối, viết hoa. "Nguyễn Văn Khách" → "NK".
 * Trước đây header và trang tài khoản tính hai kiểu khác nhau ("NK" và "VK") cho cùng một người.
 */
export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = [...parts[0]][0];
  const last = parts.length > 1 ? [...parts[parts.length - 1]][0] : '';
  return `${first}${last}`.toLocaleUpperCase('vi-VN');
}

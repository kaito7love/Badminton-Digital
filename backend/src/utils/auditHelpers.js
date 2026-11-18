// Hàm thuần cho nhật ký kiểm toán (kế hoạch 44) — không đọc DB nên test được.

/**
 * Che định danh đăng nhập sai trước khi ghi nhật ký: đủ để nhận ra "ai đang bị dò", không đủ để lộ cả số/email.
 * `0903333333` → `090***333`; `ten.dai@x.com` → `t***@x.com`; chuỗi lạ → `***`.
 */
const maskIdentifier = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '***';
  if (raw.includes('@')) {
    const [local, ...rest] = raw.split('@');
    const domain = rest.join('@');
    return `${local.slice(0, 1) || '*'}***@${domain.slice(0, 64)}`;
  }
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.length >= 7) return `${digits.slice(0, 3)}***${digits.slice(-3)}`;
  return '***';
};

/**
 * Chống tràn bảng khi bị dò mật khẩu: cùng (khoá, IP) chỉ được ghi một dòng mỗi `windowMs`. Bộ nhớ trong tiến
 * trình, tự dọn khi quá lớn — chỉ để giảm tải; không phải cơ chế bảo mật (limiter đăng nhập đã chặn).
 */
const createThrottle = ({ windowMs = 60 * 1000, max = 5000 } = {}) => {
  const seen = new Map();
  return (key, now = Date.now()) => {
    const last = seen.get(key);
    if (last !== undefined && now - last < windowMs) return false;
    if (seen.size >= max) {
      for (const [k, t] of seen) if (now - t >= windowMs) seen.delete(k);
      if (seen.size >= max) seen.clear();
    }
    seen.set(key, now);
    return true;
  };
};

/**
 * Ô CSV an toàn: bắt đầu bằng `= + - @` (hoặc tab/CR) thì Excel hiểu là công thức → thêm `'` phía trước; bọc ngoặc kép
 * khi có dấu phẩy, ngoặc kép hay xuống dòng.
 */
const csvCell = (value) => {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csvRow = (values) => values.map(csvCell).join(',');

module.exports = { maskIdentifier, createThrottle, csvCell, csvRow };

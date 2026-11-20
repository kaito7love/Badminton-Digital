// Nhãn dễ đọc cho một phiên đăng nhập (kế hoạch 55, M1): chỉ để người dùng nhận ra thiết bị của mình.
// Thuần hàm, không phụ thuộc thư viện — user-agent là chuỗi do client tự khai nên chỉ dùng để hiển thị.

const BROWSERS = [
  [/edg(e|a|ios)?\//i, 'Edge'],
  [/opr\/|opera/i, 'Opera'],
  [/firefox|fxios/i, 'Firefox'],
  [/chrome|crios/i, 'Chrome'],
  [/safari/i, 'Safari']
];
const SYSTEMS = [
  [/windows/i, 'Windows'],
  [/android/i, 'Android'],
  [/iphone|ipad|ipod/i, 'iOS'],
  [/mac os|macintosh/i, 'macOS'],
  [/linux/i, 'Linux']
];

const firstMatch = (table, ua) => (table.find(([re]) => re.test(ua)) || [null, null])[1];

/** "Chrome · Windows"; thiếu thông tin thì "Thiết bị không rõ". */
const describeDevice = (userAgent) => {
  const ua = String(userAgent || '');
  const parts = [firstMatch(BROWSERS, ua), firstMatch(SYSTEMS, ua)].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Thiết bị không rõ';
};

/** Che bớt IP: IPv4 → a.b.*.*, IPv6 → hai nhóm đầu. Rỗng/lạ → null. */
const maskIp = (ip) => {
  const value = String(ip || '').replace(/^::ffff:/i, '');
  if (value === '::1') return '::1'; // loopback (máy chủ dev) — không có gì để che
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return `${value.split('.').slice(0, 2).join('.')}.*.*`;
  if (value.includes(':')) return `${value.split(':').filter(Boolean).slice(0, 2).join(':')}:*`;
  return null;
};

module.exports = { describeDevice, maskIp };

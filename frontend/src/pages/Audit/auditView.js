// Logic thuần của trang /audit (kế hoạch 44) — không đụng DOM/axios nên test được bằng Vitest.

export const EMPTY_FILTERS = Object.freeze({
  branchId: '', actorId: '', role: '', action: '', outcome: '', ip: '', requestId: '', q: '', from: '', to: ''
});

/** Nhóm hành động để chọn nhanh: `value` gửi nguyên cho `?action=` (hậu tố * = theo nhóm). */
export const ACTION_GROUPS = Object.freeze([
  { value: '', label: 'Tất cả hành động' },
  { value: 'auth.*', label: 'Xác thực (đăng nhập, mật khẩu…)' },
  { value: 'setting.*', label: 'Đổi cài đặt' },
  { value: 'booking.*', label: 'Đặt sân' },
  { value: 'invoice.*,payment.*', label: 'Hoá đơn và thanh toán' },
  { value: 'employee.*', label: 'Nhân viên' },
  { value: 'audit.*', label: 'Xuất nhật ký' }
]);

/** Bộ lọc đang bật → tham số gửi lên server (bỏ ô rỗng, cắt khoảng trắng). */
export function buildParams(filters, page = 1, limit = 20) {
  const params = { page, limit };
  for (const [key, value] of Object.entries(filters || {})) {
    const text = String(value ?? '').trim();
    if (text) params[key] = text;
  }
  return params;
}

/** Số bộ lọc đang bật (để hiện nút "Xoá lọc"). */
export const countActiveFilters = (filters) => Object.values(filters || {}).filter((v) => String(v ?? '').trim()).length;

/** Tên người cho cột "Người thực hiện": tài khoản → họ tên (hoặc email); không có → "Hệ thống / chưa đăng nhập". */
export function actorLabel(log) {
  if (log?.user) return log.user.fullName || log.user.email || `#${log.user.id}`;
  return log?.action === 'auth.login_failed' ? 'Chưa đăng nhập' : 'Hệ thống';
}

export const outcomeTone = (outcome) => (outcome === 'failure' ? 'bad' : 'ok');
export const outcomeLabel = (outcome) => (outcome === 'failure' ? 'Thất bại' : 'Thành công');

/** Rút gọn user-agent thành "Chrome · Windows" để bảng không phình; chuỗi gốc vẫn xem được ở ngăn chi tiết. */
export function deviceLabel(userAgent) {
  const ua = String(userAgent || '');
  if (!ua) return '—';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : null;
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : null;
  // Không phải trình duyệt (script, `node`, `curl`, app gọi API): ghi rõ thay vì hiện mã (báo cáo 78).
  if (!browser && !os) return /^(node|curl|axios|undici|python|postman|okhttp|go-http)/i.test(ua) ? 'Không phải trình duyệt' : ua.length > 24 ? `${ua.slice(0, 24)}…` : ua;
  return [browser, os].filter(Boolean).join(' · ');
}

/** Một cặp cũ → mới cho từng khoá thay đổi, để ngăn chi tiết hiện dạng so sánh thay vì hai khối JSON. */
export function diffEntries(oldValues, newValues) {
  const a = oldValues && typeof oldValues === 'object' ? oldValues : {};
  const b = newValues && typeof newValues === 'object' ? newValues : {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return keys
    .map((key) => ({ key, before: a[key], after: b[key], changed: JSON.stringify(a[key]) !== JSON.stringify(b[key]) }))
    .sort((x, y) => Number(y.changed) - Number(x.changed));
}

export const formatValue = (value) => {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

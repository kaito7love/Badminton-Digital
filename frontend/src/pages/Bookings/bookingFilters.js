// Bộ lọc danh sách đặt sân của nhân viên (kế hoạch 79 đợt 3). Hàm thuần, có Vitest.
//
// Bộ lọc nằm trên địa chỉ (`?date=&status=&courtId=&q=`) để tải lại trang hay bấm Quay lại không mất.
// Mặc định xem HÔM NAY (lịch của ngày làm việc), `date=all` là xem mọi ngày.
// API `GET /bookings` đã nhận `date`, `status`, `courtId`, `sort`; tìm theo SĐT/tên chưa có ở API
// (chủ dự án chưa cho đổi API), nên chỉ tìm trong ngày đang xem — trang tải cả ngày (tối đa 100 lịch).

export const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
export const DAY_LIMIT = 100;
export const PAGE_LIMIT = 20;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Đọc bộ lọc từ URLSearchParams; giá trị lạ bị bỏ qua (không để một địa chỉ hỏng gây 400). */
export function readFilters(params, today) {
  const get = (k) => (params && typeof params.get === 'function' ? params.get(k) : null) || '';
  const rawDate = get('date');
  const date = rawDate === 'all' ? '' : DATE_RE.test(rawDate) ? rawDate : today;
  const status = STATUSES.includes(get('status')) ? get('status') : '';
  const courtId = /^\d{1,10}$/.test(get('courtId')) ? get('courtId') : '';
  const q = get('q').slice(0, 50);
  return { date, status, courtId, q };
}

/** Bộ lọc → tham số địa chỉ (bỏ giá trị mặc định cho gọn). */
export function writeFilters(filters, today) {
  const out = {};
  if (!filters.date) out.date = 'all';
  else if (filters.date !== today) out.date = filters.date;
  if (filters.status) out.status = filters.status;
  if (filters.courtId) out.courtId = filters.courtId;
  if (filters.q && filters.date) out.q = filters.q;
  return out;
}

/**
 * Bộ lọc → tham số gửi `GET /bookings`.
 * Một ngày: tải cả ngày, xếp theo giờ tăng dần (đúng thứ tự làm việc ở quầy).
 * Mọi ngày: phân trang, mới nhất trước (trước đây cũ nhất lên đầu, lịch hôm nay bị chôn ở trang cuối).
 */
export function toQuery(filters, page = 1) {
  const query = filters.date
    ? { date: filters.date, sort: 'asc', limit: DAY_LIMIT, page: 1 }
    : { sort: 'desc', limit: PAGE_LIMIT, page };
  if (filters.status) query.status = filters.status;
  if (filters.courtId) query.courtId = Number(filters.courtId);
  return query;
}

const fold = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
const digits = (text) => String(text || '').replace(/\D/g, '');

/** Lịch có khớp chữ tìm không: số thì so SĐT (chứa), chữ thì so tên không dấu (chứa). Rỗng = khớp hết. */
export function matchesSearch(booking, q) {
  const text = String(q || '').trim();
  if (!text) return true;
  const phone = booking?.customer?.phone || '';
  const name = booking?.customer?.fullName || '';
  const d = digits(text);
  if (d.length >= 3 && d.length === text.replace(/[\s.+-]/g, '').length) {
    const p = digits(phone);
    // +84 / 84 đầu số → 0
    const local = d.startsWith('84') && d.length > 9 ? `0${d.slice(2)}` : d;
    return p.includes(local);
  }
  return fold(name).includes(fold(text));
}

/** Bộ lọc có đang khác mặc định (hôm nay, mọi trạng thái, mọi sân, không tìm) không. */
export const isFiltered = (filters, today) =>
  filters.date !== today || Boolean(filters.status || filters.courtId || filters.q);

/** Ngày `YYYY-MM-DD` cộng/trừ n ngày (lịch, không múi giờ). */
export function shiftDate(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

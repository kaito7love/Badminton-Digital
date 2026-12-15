// Dữ liệu biểu đồ doanh thu và nhãn kỳ (kế hoạch 80 đợt 4). Thuần, có test.
//
// Trước đây: lấy 7 dòng đầu của báo cáo (chỉ có những ngày CÓ doanh thu) rồi vẽ đường cong trơn — ngày không bán gì bị bỏ
// mất, đường cong uốn xuống dưới 0 giữa hai điểm. Giờ: đủ từng ngày liên tiếp (ngày không có doanh thu = cột 0), vẽ cột.

const pad = (n) => String(n).padStart(2, '0');
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const parseDay = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
};
const isoDay = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** `n` ngày liên tiếp kết thúc ở `today` (YYYY-MM-DD theo giờ chi nhánh), cũ trước. */
export function lastNDays(today, n = 7) {
  const end = parseDay(today);
  if (!end) return [];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - (n - 1 - i));
    return isoDay(d);
  });
}

/** `n` tháng liên tiếp kết thúc ở tháng của `today`, dạng YYYY-MM. */
export function lastNMonths(today, n = 7) {
  const m = /^(\d{4})-(\d{2})/.exec(String(today || ''));
  if (!m) return [];
  let y = Number(m[1]);
  let mo = Number(m[2]);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.unshift(`${y}-${pad(mo)}`);
    mo -= 1;
    if (mo === 0) { mo = 12; y -= 1; }
  }
  return out;
}

export const shortDayLabel = (iso) => {
  const d = parseDay(iso);
  return d ? `${WEEKDAY[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}` : iso;
};
const monthLabel = (ym) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  return m ? `T${Number(m[2])}/${m[1]}` : ym;
};

/**
 * Chuỗi điểm cho biểu đồ cột. `period` daily → 7 ngày, monthly → 7 tháng (đủ cả kỳ 0 đồng); quarterly → các kỳ có dữ liệu,
 * tối đa 7 (backend trả "2026-Q4"; không tự bịa quý không có trong dữ liệu).
 */
export function revenueSeries(rows, period, today, n = 7) {
  const byKey = new Map((rows || []).map((r) => [String(r.date), r]));
  const point = (key, label) => ({
    key,
    label,
    revenue: Number(byKey.get(key)?.totalRevenue || 0),
    transactions: Number(byKey.get(key)?.totalTransactions || 0),
  });
  if (period === 'daily') return lastNDays(today, n).map((k) => point(k, shortDayLabel(k)));
  if (period === 'monthly') return lastNMonths(today, n).map((k) => point(k, monthLabel(k)));
  return [...(rows || [])]
    .slice(0, n)
    .reverse()
    .map((r) => point(String(r.date), String(r.date).replace(/^(\d{4})-Q(\d)$/, 'Quý $2/$1')));
}

/** Trục Y gọn: 1.250.000 → "1,3 tr", 850.000 → "850 k", 0 → "0". */
export function compactMoney(value) {
  const v = Number(value) || 0;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (Math.abs(v) >= 1e3) return `${Math.round(v / 1e3).toLocaleString('vi-VN')} k`;
  return String(Math.round(v));
}

/** "09/12–15/12" cho một chuỗi ngày (khác năm thì ghi năm hai đầu). */
export function dayRangeLabel(firstIso, lastIso) {
  const a = parseDay(firstIso);
  const b = parseDay(lastIso);
  if (!a || !b) return '';
  const dm = (d) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${dm(a)}/${a.getUTCFullYear()}–${dm(b)}/${b.getUTCFullYear()}`;
  return `${dm(a)}–${dm(b)}/${b.getUTCFullYear()}`;
}

/** Nhãn kỳ của biểu đồ theo `period`. */
export function seriesPeriodLabel(series, period) {
  if (!series.length) return '';
  const first = series[0].key;
  const last = series[series.length - 1].key;
  if (period === 'daily') return `${series.length} ngày gần nhất · ${dayRangeLabel(first, last)}`;
  if (period === 'monthly') return `${series.length} tháng gần nhất · ${series[0].label}–${series[series.length - 1].label}`;
  return `${series.length} quý có doanh thu gần nhất`;
}

/**
 * Kỳ của con số "Tổng doanh thu" trên trang báo cáo: báo cáo không lọc ngày nên là tổng từ trước tới nay — ghi rõ từ ngày
 * nào tới ngày nào (theo dữ liệu ngày), thay vì để một con số không có kỳ.
 */
export function allTimeLabel(dailyRows) {
  const days = (dailyRows || []).map((r) => String(r.date)).filter((d) => parseDay(d)).sort();
  if (!days.length) return 'Chưa có doanh thu';
  return `Từ trước tới nay · ${dayRangeLabel(days[0], days[days.length - 1])}`;
}

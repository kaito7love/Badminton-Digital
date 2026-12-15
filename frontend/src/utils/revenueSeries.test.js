import { describe, expect, test } from 'vitest';
import { allTimeLabel, compactMoney, dayRangeLabel, lastNDays, lastNMonths, revenueSeries, seriesPeriodLabel, shortDayLabel } from './revenueSeries';

describe('chuỗi doanh thu cho biểu đồ cột (kế hoạch 80)', () => {
  const rows = [ // backend: mới nhất trước, chỉ ngày có doanh thu
    { date: '2026-12-15', totalRevenue: '1250000', totalTransactions: 5 },
    { date: '2026-12-12', totalRevenue: '300000', totalTransactions: 1 },
    { date: '2026-12-01', totalRevenue: '999000', totalTransactions: 2 },
  ];

  test('đủ 7 ngày liên tiếp tới hôm nay, ngày không bán = 0, cũ trước', () => {
    const s = revenueSeries(rows, 'daily', '2026-12-15');
    expect(s.map((p) => p.key)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
    expect(s.map((p) => p.revenue)).toEqual([0, 0, 0, 300000, 0, 0, 1250000]);
    expect(s.at(-1).label).toBe('T3 15/12');
  });

  test('ngày ngoài 7 ngày không lọt vào biểu đồ', () => {
    expect(revenueSeries(rows, 'daily', '2026-12-15').some((p) => p.key === '2026-12-01')).toBe(false);
  });

  test('qua tháng, qua năm', () => {
    expect(lastNDays('2027-01-02', 4)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(lastNDays('2028-03-01', 2)).toEqual(['2028-02-29', '2028-03-01']);
    expect(lastNMonths('2027-02-10', 3)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  test('tháng: đủ 7 tháng, nhãn T12/2026', () => {
    const s = revenueSeries([{ date: '2026-12', totalRevenue: 5 }, { date: '2026-10', totalRevenue: 3 }], 'monthly', '2026-12-15');
    expect(s).toHaveLength(7);
    expect(s.map((p) => p.revenue)).toEqual([0, 0, 0, 0, 3, 0, 5]);
    expect(s.at(-1).label).toBe('T12/2026');
  });

  test('quý: chỉ các kỳ có dữ liệu, nhãn tiếng Việt', () => {
    const s = revenueSeries([{ date: '2026-Q4', totalRevenue: 9 }, { date: '2026-Q3', totalRevenue: 1 }], 'quarterly', '2026-12-15');
    expect(s.map((p) => p.label)).toEqual(['Quý 3/2026', 'Quý 4/2026']);
  });

  test('hôm nay không hợp lệ → rỗng (không vẽ trục sai)', () => {
    expect(revenueSeries(rows, 'daily', '')).toEqual([]);
  });
});

describe('nhãn số và kỳ (kế hoạch 80)', () => {
  test('trục Y gọn', () => {
    expect(compactMoney(1250000)).toBe('1,3 tr');
    expect(compactMoney(6000000)).toBe('6 tr');
    expect(compactMoney(850000)).toBe('850 k');
    expect(compactMoney(0)).toBe('0');
  });

  test('khoảng ngày', () => {
    expect(dayRangeLabel('2026-12-09', '2026-12-15')).toBe('09/12–15/12/2026');
    expect(dayRangeLabel('2026-12-29', '2027-01-04')).toBe('29/12/2026–04/01/2027');
    expect(shortDayLabel('2026-12-13')).toBe('CN 13/12');
  });

  test('nhãn kỳ biểu đồ', () => {
    const s = revenueSeries([], 'daily', '2026-12-15');
    expect(seriesPeriodLabel(s, 'daily')).toBe('7 ngày gần nhất · 09/12–15/12/2026');
  });

  test('tổng doanh thu ghi rõ là từ trước tới nay, từ ngày nào', () => {
    expect(allTimeLabel([{ date: '2026-12-15' }, { date: '2026-11-02' }])).toBe('Từ trước tới nay · 02/11–15/12/2026');
    expect(allTimeLabel([])).toBe('Chưa có doanh thu');
  });
});

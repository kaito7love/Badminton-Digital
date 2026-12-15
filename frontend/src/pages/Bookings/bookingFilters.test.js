import { describe, test, expect } from 'vitest';
import { readFilters, writeFilters, toQuery, matchesSearch, isFiltered, shiftDate } from './bookingFilters';

const today = '2026-12-15';
const P = (s) => new URLSearchParams(s);

describe('readFilters / writeFilters', () => {
  test('mặc định là hôm nay, mọi trạng thái', () => {
    expect(readFilters(P(''), today)).toEqual({ date: today, status: '', courtId: '', q: '' });
  });
  test('date=all là mọi ngày; giá trị lạ bị bỏ', () => {
    expect(readFilters(P('date=all'), today).date).toBe('');
    expect(readFilters(P('date=15/12/2026&status=PAID&courtId=abc'), today)).toEqual({ date: today, status: '', courtId: '', q: '' });
    expect(readFilters(P('date=2026-12-20&status=pending&courtId=3&q=0909'), today)).toEqual({ date: '2026-12-20', status: 'pending', courtId: '3', q: '0909' });
  });
  test('ghi ngược lại gọn: bỏ mặc định, q chỉ khi có ngày', () => {
    expect(writeFilters({ date: today, status: '', courtId: '', q: '' }, today)).toEqual({});
    expect(writeFilters({ date: '', status: 'pending', courtId: '', q: 'an' }, today)).toEqual({ date: 'all', status: 'pending' });
    expect(writeFilters({ date: '2026-12-16', status: '', courtId: '2', q: 'an' }, today)).toEqual({ date: '2026-12-16', courtId: '2', q: 'an' });
  });
});

describe('toQuery', () => {
  test('một ngày: tải cả ngày theo giờ tăng dần', () => {
    expect(toQuery({ date: today, status: 'pending', courtId: '2', q: 'x' }, 5)).toEqual({ date: today, sort: 'asc', limit: 100, page: 1, status: 'pending', courtId: 2 });
  });
  test('mọi ngày: phân trang, mới nhất trước', () => {
    expect(toQuery({ date: '', status: '', courtId: '', q: '' }, 3)).toEqual({ sort: 'desc', limit: 20, page: 3 });
  });
});

describe('matchesSearch', () => {
  const b = { customer: { fullName: 'Nguyễn Văn Đạt', phone: '0909123456' } };
  test('tìm theo SĐT (một phần, có +84)', () => {
    expect(matchesSearch(b, '0909')).toBe(true);
    expect(matchesSearch(b, '123 456')).toBe(true);
    expect(matchesSearch(b, '+84909123456')).toBe(true);
    expect(matchesSearch(b, '0988')).toBe(false);
  });
  test('tìm theo tên không dấu, không phân biệt hoa thường', () => {
    expect(matchesSearch(b, 'dat')).toBe(true);
    expect(matchesSearch(b, 'VĂN đạt')).toBe(true);
    expect(matchesSearch(b, 'khach')).toBe(false);
  });
  test('khách vãng lai không có hồ sơ: chỉ khớp khi ô tìm rỗng', () => {
    expect(matchesSearch({}, '')).toBe(true);
    expect(matchesSearch({}, 'an')).toBe(false);
  });
});

test('isFiltered, shiftDate', () => {
  expect(isFiltered({ date: today, status: '', courtId: '', q: '' }, today)).toBe(false);
  expect(isFiltered({ date: '', status: '', courtId: '', q: '' }, today)).toBe(true);
  expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
  expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
});

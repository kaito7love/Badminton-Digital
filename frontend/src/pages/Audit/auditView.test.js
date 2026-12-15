import { describe, expect, test } from 'vitest';
import { buildParams, countActiveFilters, actorLabel, outcomeTone, outcomeLabel, deviceLabel, diffEntries, formatValue, EMPTY_FILTERS, ACTION_GROUPS } from './auditView';

describe('buildParams', () => {
  test('bỏ ô rỗng và khoảng trắng, giữ page/limit', () => {
    expect(buildParams({ ...EMPTY_FILTERS, action: 'auth.*', ip: '  ', outcome: 'failure' }, 3, 50))
      .toEqual({ page: 3, limit: 50, action: 'auth.*', outcome: 'failure' });
  });
  test('mặc định trang 1, 20 dòng', () => expect(buildParams({})).toEqual({ page: 1, limit: 20 }));
  test('countActiveFilters đếm đúng', () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, ip: '1.2.3.4', q: ' ' , from: '2026-11-01' })).toBe(2);
  });
});

describe('nhãn', () => {
  test('actorLabel', () => {
    expect(actorLabel({ user: { id: 1, fullName: 'Quản Trị Viên' } })).toBe('Quản Trị Viên');
    expect(actorLabel({ user: { id: 2, email: 'a@x.com' } })).toBe('a@x.com');
    expect(actorLabel({ action: 'auth.login_failed' })).toBe('Chưa đăng nhập');
    expect(actorLabel({ action: 'booking.expired' })).toBe('Hệ thống');
  });
  test('kết quả', () => {
    expect(outcomeTone('failure')).toBe('bad');
    expect(outcomeTone('success')).toBe('ok');
    expect(outcomeLabel('failure')).toBe('Thất bại');
    expect(outcomeLabel(undefined)).toBe('Thành công');
  });
  test('deviceLabel rút gọn user-agent', () => {
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0 Safari/537.36')).toBe('Chrome · Windows');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iOS');
    expect(deviceLabel('curl/8.4.0')).toBe('Không phải trình duyệt');
    expect(deviceLabel('node')).toBe('Không phải trình duyệt');
    expect(deviceLabel('')).toBe('—');
    expect(deviceLabel(null)).toBe('—');
  });
});

describe('diffEntries / formatValue', () => {
  test('khoá đổi đứng trước, khoá giữ nguyên sau', () => {
    const rows = diffEntries({ a: 1, b: 2, c: 3 }, { a: 1, b: 5, d: 4 });
    expect(rows.map((r) => [r.key, r.changed])).toEqual([['b', true], ['c', true], ['d', true], ['a', false]]);
  });
  test('thiếu một phía vẫn chạy', () => {
    expect(diffEntries(null, { x: 1 })).toEqual([{ key: 'x', before: undefined, after: 1, changed: true }]);
    expect(diffEntries(undefined, undefined)).toEqual([]);
  });
  test('formatValue', () => {
    expect(formatValue(undefined)).toBe('—');
    expect(formatValue(null)).toBe('null');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
    expect(formatValue(17)).toBe('17');
  });
});

describe('nhóm hành động', () => {
  test('có nhóm Xác thực dùng hậu tố *', () => {
    expect(ACTION_GROUPS.find((g) => g.label.startsWith('Xác thực')).value).toBe('auth.*');
    expect(ACTION_GROUPS[0].value).toBe('');
  });
});

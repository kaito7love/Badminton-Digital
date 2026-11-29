import { describe, expect, test } from 'vitest';
import { lastSeenText, orderSessions, otherSessionsCount } from './devicesView';

const NOW = new Date('2026-11-20T10:00:00Z').getTime();
const ago = (ms) => new Date(NOW - ms).toISOString();

describe('lastSeenText', () => {
  test.each([
    [ago(10 * 1000), 'Vừa xong'],
    [ago(5 * 60 * 1000), '5 phút trước'],
    [ago(3 * 3600 * 1000), '3 giờ trước'],
    [ago(2 * 86400 * 1000), '2 ngày trước']
  ])('%s → %s', (value, expected) => expect(lastSeenText(value, NOW)).toBe(expected));

  test('thiếu hoặc sai → gạch ngang; thời điểm ở tương lai (lệch đồng hồ) → vừa xong', () => {
    expect(lastSeenText(null, NOW)).toBe('—');
    expect(lastSeenText('không phải ngày', NOW)).toBe('—');
    expect(lastSeenText(new Date(NOW + 60000).toISOString(), NOW)).toBe('Vừa xong');
  });
});

describe('orderSessions / otherSessionsCount', () => {
  const list = [{ id: 1, current: false }, { id: 2, current: true }, { id: 3, current: false }];
  test('thiết bị này lên đầu, giữ thứ tự còn lại', () => {
    expect(orderSessions(list).map((s) => s.id)).toEqual([2, 1, 3]);
  });
  test('đếm thiết bị khác; đầu vào không phải mảng thì an toàn', () => {
    expect(otherSessionsCount(list)).toBe(2);
    expect(otherSessionsCount(null)).toBe(0);
    expect(orderSessions(undefined)).toEqual([]);
  });
});

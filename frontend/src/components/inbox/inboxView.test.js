import { describe, expect, test } from 'vitest';
import { GROUPS, groupIcon, groupLabel, inboxLabel, badge, applyReadAll, safeLink } from './inboxView';

describe('inboxView', () => {
  test('badge: rỗng khi 0, 99+ khi nhiều', () => {
    expect(badge(0)).toBe('');
    expect(badge(undefined)).toBe('');
    expect(badge(7)).toBe('7');
    expect(badge(100)).toBe('99+');
  });
  test('inboxLabel cho trình đọc màn hình', () => {
    expect(inboxLabel(0)).toBe('Thông báo');
    expect(inboxLabel(3)).toBe('Thông báo, 3 chưa đọc');
  });
  test('nhóm: có 6 nhóm + "Tất cả", biểu tượng và nhãn', () => {
    expect(GROUPS).toHaveLength(7);
    expect(GROUPS[0]).toEqual({ value: '', label: 'Tất cả' });
    expect(groupIcon('security')).toBe('🛡️');
    expect(groupIcon('la')).toBe('🔔');
    expect(groupLabel('order')).toBe('Đơn hàng');
    expect(groupLabel('la')).toBe('Khác');
  });
  test('applyReadAll: mọi dòng thành đã đọc, đếm về 0, không đổi dữ liệu khác', () => {
    const state = { items: [{ id: 1, unread: true, title: 'a' }, { id: 2, unread: false, title: 'b' }], unreadCount: 1 };
    const next = applyReadAll(state);
    expect(next.unreadCount).toBe(0);
    expect(next.items.map((i) => i.unread)).toEqual([false, false]);
    expect(next.items[0].title).toBe('a');
    expect(state.items[0].unread).toBe(true); // không sửa state gốc
  });
  test('safeLink chỉ nhận đường dẫn nội bộ', () => {
    expect(safeLink('/bookings')).toBe('/bookings');
    expect(safeLink('/audit?outcome=failure')).toBe('/audit?outcome=failure');
    expect(safeLink('//evil.com')).toBe('/inbox');
    expect(safeLink('https://evil.com')).toBe('/inbox');
    expect(safeLink('javascript:alert(1)')).toBe('/inbox');
    expect(safeLink(undefined)).toBe('/inbox');
  });
});

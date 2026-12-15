import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  MOBILE_QUICK, NAV_GROUPS, activeGroupKey, isGroupOpen, isItemActive, mobileQuickItems, parseClosedGroups, toggleGroup, visibleGroupsFor,
} from './adminNav';

const ALL = NAV_GROUPS.flatMap((g) => g.items);

describe('menu quản trị (kế hoạch 80 đợt 1)', () => {
  test('mỗi mục một icon riêng (trước đây 🏆 👥 🎟️ trùng, 📋 bốn lần)', () => {
    const icons = ALL.map((i) => i.icon);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  test('nhãn viết hoa chữ đầu kiểu tiếng Việt, không Viết Hoa Từng Chữ', () => {
    for (const item of ALL) {
      const rest = item.label.split(' ').slice(1);
      expect(rest.filter((w) => /^\p{Lu}/u.test(w)), item.label).toEqual([]);
    }
  });

  test('bộ icon không còn emoji', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../components/icons/index.jsx'), 'utf8');
    expect(src.match(/\p{Extended_Pictographic}/gu)).toBeNull();
    expect(fs.existsSync(path.resolve(__dirname, './icons.jsx'))).toBe(false);
  });

  test('nhân viên không thấy mục của quản lý; tắt thi đấu thì mất cả nhóm', () => {
    const emp = visibleGroupsFor('employee', false);
    const paths = emp.flatMap((g) => g.items.map((i) => i.path));
    expect(paths).not.toContain('/dashboard');
    expect(paths).not.toContain('/settings');
    expect(emp.find((g) => g.key === 'thi-dau')).toBeUndefined();
    expect(emp.find((g) => g.key === 'he-thong')).toBeUndefined();
    const admin = visibleGroupsFor('admin', true).flatMap((g) => g.items);
    expect(admin.length).toBe(ALL.length); // admin thấy đủ cả 20 mục
  });

  test.each([
    ['admin', ['/dashboard', '/courts', '/bookings', '/retail']],
    ['branch_manager', ['/dashboard', '/courts', '/bookings', '/retail']],
    ['employee', ['/courts', '/bookings', '/retail', '/customers']],
  ])('thanh dưới điện thoại của %s là việc hằng giờ, có "Đặt sân", không có "Sơ đồ mặt bằng"', (role, expected) => {
    const { quick, overflow } = mobileQuickItems(role, visibleGroupsFor(role, true));
    expect(quick.map((i) => i.path)).toEqual(expected);
    expect(quick.map((i) => i.path)).not.toContain('/courts/layout');
    expect(overflow).toBeGreaterThan(0);
    expect(MOBILE_QUICK[role]).toEqual(expected);
  });

  test('mục có prefix sáng ở trang con; /courts không sáng ở /courts/layout', () => {
    const t = ALL.find((i) => i.path === '/competition/tournaments');
    expect(isItemActive(t, '/competition/tournaments/abc')).toBe(true);
    const courts = ALL.find((i) => i.path === '/courts');
    expect(isItemActive(courts, '/courts/layout')).toBe(false);
  });

  test('nhóm chứa trang đang mở luôn mở dù từng bị thu gọn', () => {
    const groups = visibleGroupsFor('admin', true);
    const active = activeGroupKey(groups, '/competition/sessions/5');
    expect(active).toBe('thi-dau');
    expect(isGroupOpen('thi-dau', ['thi-dau'], active)).toBe(true);
    expect(isGroupOpen('quan-ly', ['quan-ly'], active)).toBe(false);
    expect(isGroupOpen('quan-ly', [], active)).toBe(true);
  });

  test('lưu trạng thái thu gọn: bật/tắt, dữ liệu hỏng coi như mở hết', () => {
    expect(toggleGroup([], 'a')).toEqual(['a']);
    expect(toggleGroup(['a', 'b'], 'a')).toEqual(['b']);
    expect(parseClosedGroups('["a",1,null]')).toEqual(['a']);
    expect(parseClosedGroups('{bad')).toEqual([]);
    expect(parseClosedGroups(null)).toEqual(['thi-dau', 'quan-ly']); // chưa từng bấm → mặc định
    expect(parseClosedGroups('[]')).toEqual([]); // người dùng đã mở hết → giữ
    expect(parseClosedGroups('{"a":1}')).toEqual([]);
  });
});

import { describe, expect, test } from 'vitest';
import { addExtrasSummary, courtMenuItems, extrasToAdd } from './courtCard';

describe('menu "⋯" của thẻ sân (kế hoạch 80)', () => {
  test('sân trống: sửa, bảo trì, ngưng, xoá (xoá cuối, đỏ, tách riêng)', () => {
    const items = courtMenuItems('open');
    expect(items.map((i) => i.key)).toEqual(['edit', 'maintenance', 'inactive', 'delete']);
    expect(items.at(-1)).toMatchObject({ danger: true, separated: true });
  });

  test.each(['busy', 'maintenance', 'inactive'])('sân %s: chỉ sửa, không xoá được', (status) => {
    expect(courtMenuItems(status).map((i) => i.key)).toEqual(['edit']);
  });
});

describe('thêm nhiều loại nước / cầu một lần (kế hoạch 80)', () => {
  const list = [{ id: 1, name: 'Nước suối' }, { id: 2, name: 'Cầu Thành Công' }, { id: 3, name: 'Revive' }];

  test('chỉ gửi món có số lượng > 0, đúng thứ tự trên màn hình, số nguyên', () => {
    expect(extrasToAdd({ 3: 2, 1: 1, 2: 0 }, list)).toEqual([
      { extraId: 1, name: 'Nước suối', quantity: 1 },
      { extraId: 3, name: 'Revive', quantity: 2 },
    ]);
    expect(extrasToAdd({ 1: '2.7', 2: -1, 3: 'abc' }, list)).toEqual([{ extraId: 1, name: 'Nước suối', quantity: 2 }]);
    expect(extrasToAdd({}, list)).toEqual([]);
  });

  test('báo kết quả: hết / một phần / không được gì', () => {
    expect(addExtrasSummary([{ ok: true, name: 'Nước suối', quantity: 2 }])).toEqual({ kind: 'ok', message: 'Đã thêm Nước suối ×2.' });
    const partial = addExtrasSummary([
      { ok: true, name: 'Nước suối', quantity: 2 },
      { ok: false, name: 'Revive', quantity: 5, error: 'Không đủ tồn kho. Hiện có: 3' },
    ]);
    expect(partial.kind).toBe('partial');
    expect(partial.message).toBe('Đã thêm Nước suối ×2. Chưa thêm: Revive: Không đủ tồn kho. Hiện có: 3');
    expect(addExtrasSummary([{ ok: false, name: 'Revive', quantity: 1, error: 'x' }]).kind).toBe('error');
  });
});

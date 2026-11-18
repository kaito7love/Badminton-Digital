import { beforeEach, describe, expect, test } from 'vitest';
import { toast, getToasts, dismissToast, clearToasts, subscribe, MAX_TOASTS } from './toast';

beforeEach(() => clearToasts());

describe('toast', () => {
  test('thêm theo thứ tự, có tone và id', () => {
    toast.error('Lỗi lưu sân');
    toast.success('Đã lưu');
    expect(getToasts().map((t) => [t.tone, t.message])).toEqual([['error', 'Lỗi lưu sân'], ['success', 'Đã lưu']]);
    expect(new Set(getToasts().map((t) => t.id)).size).toBe(2);
  });
  test('cùng nội dung đang hiện thì không chồng', () => {
    const a = toast.error('Lỗi');
    const b = toast.error('Lỗi');
    expect(a).toBe(b);
    expect(getToasts()).toHaveLength(1);
  });
  test('nội dung rỗng/null bị bỏ qua', () => {
    expect(toast.error('')).toBeNull();
    expect(toast.error(undefined)).toBeNull();
    expect(getToasts()).toHaveLength(0);
  });
  test(`chỉ giữ ${MAX_TOASTS} cái mới nhất`, () => {
    for (let i = 0; i < MAX_TOASTS + 3; i += 1) toast.warning(`m${i}`);
    const msgs = getToasts().map((t) => t.message);
    expect(msgs).toHaveLength(MAX_TOASTS);
    expect(msgs[msgs.length - 1]).toBe(`m${MAX_TOASTS + 2}`);
  });
  test('dismiss gỡ đúng một cái và báo cho người nghe', () => {
    let calls = 0;
    const off = subscribe(() => { calls += 1; });
    const id = toast.error('a'); toast.error('b');
    dismissToast(id);
    expect(getToasts().map((t) => t.message)).toEqual(['b']);
    dismissToast(9999); // không có → không báo
    off();
    expect(calls).toBe(3);
  });
});

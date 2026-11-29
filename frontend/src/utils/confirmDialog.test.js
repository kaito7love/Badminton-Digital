import { afterEach, describe, expect, test } from 'vitest';
import { confirmDialog, getCurrentDialog, normalizePrompt, promptDialog, resetDialogs, settleDialog, subscribe } from './confirmDialog';

afterEach(() => resetDialogs());

describe('confirmDialog', () => {
  test('hiện một hộp, đồng ý → true, hộp biến mất', async () => {
    const p = confirmDialog({ message: 'Xoá sân?', danger: true });
    expect(getCurrentDialog()).toMatchObject({ kind: 'confirm', message: 'Xoá sân?', danger: true, confirmText: 'Đồng ý', cancelText: 'Huỷ' });
    settleDialog(true);
    await expect(p).resolves.toBe(true);
    expect(getCurrentDialog()).toBeNull();
  });

  test('huỷ → false', async () => {
    const p = confirmDialog({ message: 'x' });
    settleDialog(false);
    await expect(p).resolves.toBe(false);
  });

  test('hai hộp cùng lúc xếp hàng: hộp sau chỉ hiện khi hộp trước đã đóng, mỗi Promise giải quyết đúng một lần', async () => {
    const first = confirmDialog({ message: 'một' });
    const second = confirmDialog({ message: 'hai' });
    expect(getCurrentDialog().message).toBe('một');
    settleDialog(true);
    await expect(first).resolves.toBe(true);
    expect(getCurrentDialog().message).toBe('hai');
    settleDialog(false);
    await expect(second).resolves.toBe(false);
    settleDialog(true); // không còn hộp: không ném lỗi
    expect(getCurrentDialog()).toBeNull();
  });

  test('báo cho người nghe mỗi khi hàng đợi đổi', () => {
    let calls = 0;
    const off = subscribe(() => { calls += 1; });
    confirmDialog({ message: 'x' });
    settleDialog(false);
    off();
    expect(calls).toBe(2);
  });
});

describe('promptDialog', () => {
  test('trả chuỗi đã nhập; huỷ → null', async () => {
    const p = promptDialog({ title: 'Đổi tên', defaultValue: 'Khu A' });
    expect(getCurrentDialog()).toMatchObject({ kind: 'prompt', defaultValue: 'Khu A', maxLength: 100 });
    settleDialog('Khu B');
    await expect(p).resolves.toBe('Khu B');
    const q = promptDialog({});
    settleDialog(null);
    await expect(q).resolves.toBeNull();
  });

  test('resetDialogs giải quyết hộp đang chờ bằng "huỷ" đúng kiểu', async () => {
    const c = confirmDialog({});
    const p = promptDialog({});
    resetDialogs();
    await expect(c).resolves.toBe(false);
    await expect(p).resolves.toBeNull();
  });
});

describe('normalizePrompt', () => {
  test('cắt khoảng trắng, rỗng → null', () => {
    expect(normalizePrompt('  Sân VIP ')).toBe('Sân VIP');
    expect(normalizePrompt('   ')).toBeNull();
    expect(normalizePrompt(undefined)).toBeNull();
  });
});

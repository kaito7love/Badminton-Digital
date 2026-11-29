import { describe, expect, test } from 'vitest';
import { resolveLayoutBranch, isLayoutDirty, layoutSnapshot } from './courtLayoutState';

const branches = [{ id: 1, name: 'Chi nhánh Quận 1' }, { id: 2, name: 'Chi nhánh Quận 3' }];
const admin = { role: { name: 'admin' }, employee: { branchId: 1, branch: { id: 1, name: 'Chi nhánh Quận 1' } } };
const manager = { role: { name: 'branch_manager' }, employee: { branchId: 2, branch: { id: 2, name: 'Chi nhánh Quận 3' } } };

describe('resolveLayoutBranch', () => {
  test('admin: chi nhánh đang chọn, tên lấy từ danh sách', () => {
    expect(resolveLayoutBranch({ isAdmin: true, selectedBranchId: 2, branches, user: admin })).toEqual({ branchId: 2, branchName: 'Chi nhánh Quận 3' });
  });
  test('admin chưa chọn: rơi về chi nhánh gốc', () => {
    expect(resolveLayoutBranch({ isAdmin: true, selectedBranchId: null, branches: [], user: admin })).toEqual({ branchId: 1, branchName: 'Chi nhánh Quận 1' });
  });
  test('admin chọn chi nhánh khác khi danh sách chưa về: không mượn nhầm tên chi nhánh gốc', () => {
    expect(resolveLayoutBranch({ isAdmin: true, selectedBranchId: 2, branches: [], user: admin })).toEqual({ branchId: 2, branchName: '' });
  });
  test('quản lý: luôn chi nhánh của tài khoản (lỗi T1 — trước đây kẹt "Đang tải sơ đồ")', () => {
    expect(resolveLayoutBranch({ isAdmin: false, selectedBranchId: null, branches: [], user: manager })).toEqual({ branchId: 2, branchName: 'Chi nhánh Quận 3' });
  });
  test('quản lý còn sót khoá chi nhánh của admin cũ: vẫn là chi nhánh của mình', () => {
    expect(resolveLayoutBranch({ isAdmin: false, selectedBranchId: 1, branches: [], user: manager }).branchId).toBe(2);
  });
  test('user_info rút gọn (chưa có employee.branch): có id, tên rỗng', () => {
    expect(resolveLayoutBranch({ isAdmin: false, user: { employee: { branchId: 2 } } })).toEqual({ branchId: 2, branchName: '' });
  });
  test('tài khoản không gắn chi nhánh: branchId null', () => {
    expect(resolveLayoutBranch({ isAdmin: false, user: { role: { name: 'branch_manager' } } })).toEqual({ branchId: null, branchName: '' });
    expect(resolveLayoutBranch()).toEqual({ branchId: null, branchName: '' });
  });
  test('id dạng chuỗi (localStorage) được đổi sang số', () => {
    expect(resolveLayoutBranch({ isAdmin: true, selectedBranchId: '2', branches, user: admin }).branchId).toBe(2);
  });
});

describe('isLayoutDirty', () => {
  const state = { canvas: { width: 1000, height: 600 }, courts: [{ courtName: 'Sân 1', x: 40, y: 40, rotation: 0 }], zones: [] };
  test('chưa tải xong (bản chụp rỗng): không coi là chưa lưu', () => {
    expect(isLayoutDirty(state, '')).toBe(false);
    expect(isLayoutDirty(state, null)).toBe(false);
  });
  test('vừa tải xong, chưa sửa: sạch', () => {
    expect(isLayoutDirty(state, layoutSnapshot(state))).toBe(false);
  });
  test('kéo một sân: chưa lưu', () => {
    const moved = { ...state, courts: [{ ...state.courts[0], x: 120 }] };
    expect(isLayoutDirty(moved, layoutSnapshot(state))).toBe(true);
  });
  test('sau khi lưu (bản chụp = trạng thái mới): sạch lại', () => {
    const moved = { ...state, courts: [{ ...state.courts[0], x: 120 }] };
    expect(isLayoutDirty(moved, layoutSnapshot(moved))).toBe(false);
  });
});

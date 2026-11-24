// Logic thuần của trang "Sơ đồ mặt bằng" (kế hoạch 65, M1) — tách ra để test bằng Vitest.

/**
 * Chi nhánh mà trang sơ đồ đang sửa.
 * - Admin: chi nhánh đang chọn ở bộ chuyển (rơi về chi nhánh gốc nếu chưa chọn).
 * - Quản lý chi nhánh (và mọi vai khác): LUÔN chi nhánh của tài khoản — backend
 *   cũng chỉ cho lưu vào đúng chi nhánh này (`req.branchId`), và `BranchContext`
 *   không đặt `selectedBranchId` cho họ. Một khoá `admin_selected_branch_id` cũ còn
 *   sót trong trình duyệt không được làm họ xem nhầm sơ đồ chi nhánh khác.
 * Trả `{ branchId: null }` khi tài khoản không gắn chi nhánh nào.
 */
export function resolveLayoutBranch({ isAdmin, selectedBranchId, branches, user } = {}) {
  const own = user?.employee?.branchId ?? null;
  const branchId = (isAdmin ? selectedBranchId || own : own) || null;
  if (!branchId) return { branchId: null, branchName: '' };
  const fromList = (branches || []).find((b) => String(b.id) === String(branchId))?.name;
  const ownBranch = user?.employee?.branch;
  const fromUser = ownBranch && String(ownBranch.id ?? own) === String(branchId) ? ownBranch.name : '';
  return { branchId: Number(branchId), branchName: fromList || fromUser || '' };
}

/** Bản chụp để so "chưa lưu" — cùng một hình dạng ở mọi nơi. */
export function layoutSnapshot({ canvas, courts, zones }) {
  return JSON.stringify({ canvas, courts, zones });
}

/**
 * Có thay đổi chưa lưu không. Chưa tải xong (bản chụp rỗng) thì KHÔNG coi là
 * chưa lưu — nếu không, trình duyệt sẽ hỏi "Rời trang?" dù người dùng chưa sửa gì.
 */
export function isLayoutDirty(current, savedSnapshot) {
  if (!savedSnapshot) return false;
  return layoutSnapshot(current) !== savedSnapshot;
}

// Ai được vào đâu — khai báo một chỗ, để route, thanh điều hướng và trang đăng
// nhập không bao giờ nói khác nhau. Trước đây mọi vai trò đều bị đẩy về
// /dashboard, nên khách hàng đăng nhập xong rơi thẳng vào màn hình 403.

export const STAFF_ROLES = ['admin', 'branch_manager', 'employee'];
export const ALL_ROLES = ['admin', 'branch_manager', 'employee', 'customer'];

/** Vai trò được rút từ user, chấp nhận cả dạng chuỗi lẫn dạng object của API. */
export const roleOf = (user) =>
  (typeof user?.role === 'string' ? user.role : user?.role?.name) || null;

export const isStaff = (user) => STAFF_ROLES.includes(roleOf(user));

/**
 * Ai được sửa (`update`) hay xoá (`delete`) tài khoản nhân viên nào — cùng bảng
 * với `EmployeeService.assertCanManage` ở backend. Backend mới là chốt chặn
 * thật; ở đây chỉ để không hiện những nút bấm vào là nhận 403.
 *
 * - admin: sửa được mọi người; xoá được employee/branch_manager, không xoá
 *   admin hay chính mình.
 * - branch_manager: chỉ sửa/xoá tài khoản `employee` (API đã lọc sẵn theo chi
 *   nhánh), không đụng admin, quản lý khác hay chính mình.
 * - `restore` (cho đi làm lại, kế hoạch 80) theo đúng luật của `delete`.
 */
export const canManageStaff = (actor, targetUser, action) => {
  const actorRole = roleOf(actor);
  const targetRole = roleOf(targetUser);
  const isSelf = actor?.id != null && actor.id === targetUser?.id;

  if (actorRole === 'admin') {
    if (action === 'update') return true;
    return !isSelf && ['employee', 'branch_manager'].includes(targetRole);
  }
  if (actorRole === 'branch_manager') {
    return !isSelf && targetRole === 'employee';
  }
  return false;
};

/**
 * Trang chủ sau đăng nhập của từng vai trò — phải là màn hình họ thực sự mở
 * được. /dashboard gọi /reports/dashboard, mà API đó chỉ cho admin: đưa nhân
 * viên vào đó thì họ nhận đúng một thông báo 403 ngay khi vừa đăng nhập.
 */
export const homePathForRole = (user) => {
  const role = roleOf(user);
  if (role === 'admin' || role === 'branch_manager') return '/dashboard';
  if (role === 'employee') return '/courts';
  return '/my-bookings';
};

/** Các đường dẫn thuộc bàn làm việc của nhân viên — khách hàng vào là bị chặn. */
const STAFF_PATHS = [
  '/dashboard', '/courts', '/bookings', '/accessories', '/retail',
  '/customers', '/employees', '/history', '/reports', '/settings'
];

export const isStaffPath = (pathname) =>
  STAFF_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * Kế hoạch 68 (S6): chỉ nhận đường dẫn NỘI BỘ làm đích chuyển hướng. Hiện `from` chỉ đến từ `location.state` (không
 * lấy từ URL) nên chưa khai thác được — hàm này giữ cho điều đó đúng cả khi sau này có ai đưa `?from=` lên URL.
 * Từ chối `//evil.com` và `/\evil.com` (trình duyệt hiểu là địa chỉ khác máy chủ), mọi chuỗi có `\`, `://` hay
 * ký tự điều khiển. Sai → null (người gọi rơi về trang mặc định).
 */
export const safeInternalPath = (value) => {
  if (typeof value !== 'string' || value === '') return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  // eslint-disable-next-line no-control-regex
  if (value.includes('\\') || value.includes('://') || /[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
};

/**
 * Đăng nhập xong thì về đâu. Ưu tiên nơi người dùng đang dở việc (`from`), trừ
 * khi đó là màn hình họ không có quyền vào — lúc đó mới rơi về trang chủ của
 * vai trò. Khách bị hỏi đăng nhập giữa chừng khi đang đặt sân phải quay lại
 * đúng trang chủ để đặt nốt, chứ không bị đá sang chỗ khác.
 */
export const redirectAfterLogin = (user, from) => {
  from = safeInternalPath(from);
  if (!from) return homePathForRole(user);
  if (!isStaff(user) && isStaffPath(from)) return homePathForRole(user);
  return from;
};

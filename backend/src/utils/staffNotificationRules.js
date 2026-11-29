// Ai thấy sự kiện nào trong chuông thông báo của nhân sự (kế hoạch 44, phần B, bảng Q1). Hàm/bảng thuần, không đọc DB.
//
// Thông báo nhân viên là một LÁT CẮT của nhật ký `activity_logs` (không có bảng thông báo thứ hai): sự kiện đã được ghi
// trong cùng transaction với thay đổi gốc nên không thể lệch. Bảng này là NGUỒN DUY NHẤT — test khoá rằng mỗi `action`
// ở đây có thật trong mã nguồn (đổi tên action ở đâu đó thì test đỏ, thay vì chuông im lặng mất thông báo).

const STAFF = ['employee', 'branch_manager', 'admin'];
const MANAGERS = ['branch_manager', 'admin'];
const ADMIN = ['admin'];

/**
 * @typedef {{ action: string, roles: string[], actorRole?: string, group: string }} Rule
 *  - `actorRole`: chỉ tính khi NGƯỜI GÂY RA sự kiện có vai trò này (vd khách tự đặt, không phải nhân viên đặt hộ).
 *  - `group`: nhóm để lọc ở trang /inbox.
 */
/** @type {Rule[]} */
const RULES = [
  { action: 'booking.created', roles: STAFF, actorRole: 'customer', group: 'booking' },
  { action: 'booking.cancelled', roles: STAFF, actorRole: 'customer', group: 'booking' },
  { action: 'booking.expired', roles: STAFF, group: 'booking' },
  { action: 'sales_order.placed_online', roles: STAFF, group: 'order' },
  { action: 'sales_order.cancelled_by_customer', roles: STAFF, group: 'order' },
  { action: 'sales_order.expired_unpaid', roles: STAFF, group: 'order' },
  { action: 'payment.webhook_confirmed', roles: STAFF, group: 'payment' },
  { action: 'invoice.voided', roles: MANAGERS, group: 'payment' },
  { action: 'payment.discount_applied', roles: MANAGERS, group: 'payment' },
  { action: 'stock_movement.adjusted', roles: MANAGERS, group: 'stock' },
  { action: 'employee.created', roles: MANAGERS, group: 'staff' },
  { action: 'employee.updated', roles: MANAGERS, group: 'staff' },
  { action: 'employee.deleted', roles: MANAGERS, group: 'staff' },
  { action: 'payment.webhook_rejected', roles: ADMIN, group: 'security' },
  { action: 'setting.updated', roles: ADMIN, group: 'security' },
  { action: 'auth.password_reset_completed', roles: ADMIN, group: 'security' }
];

/** Đăng nhập thất bại dồn dập: gộp thành MỘT thông báo cho admin khi có ≥ BURST_COUNT dòng trong BURST_MINUTES phút. */
const LOGIN_BURST = Object.freeze({ action: 'auth.login_failed', count: 5, minutes: 10, roles: ADMIN, group: 'security' });

const GROUPS = Object.freeze(['booking', 'order', 'payment', 'stock', 'staff', 'security']);

const rulesFor = (role) => RULES.filter((r) => r.roles.includes(role));

/** Danh sách `action` mà vai trò này có thể thấy (để lọc SQL trước khi lọc chi tiết). */
const actionsFor = (role) => rulesFor(role).map((r) => r.action);

/**
 * Dòng nhật ký có là thông báo cho `role` không? `actorRole` = vai trò của người gây ra sự kiện (hoặc null/undefined
 * nếu hệ thống tự làm). Người gây ra sự kiện không bao giờ nhận thông báo của chính mình — việc đó do tầng gọi kiểm
 * (`log.userId !== viewerId`).
 */
const matches = (role, action, actorRole) => {
  const rule = rulesFor(role).find((r) => r.action === action);
  if (!rule) return false;
  return !rule.actorRole || rule.actorRole === actorRole;
};

const groupOf = (action) => RULES.find((r) => r.action === action)?.group || (action === LOGIN_BURST.action ? LOGIN_BURST.group : null);

module.exports = { RULES, LOGIN_BURST, GROUPS, rulesFor, actionsFor, matches, groupOf };

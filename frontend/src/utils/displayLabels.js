// Nhãn hiển thị dùng chung (kế hoạch 79 đợt 2, báo cáo 78 P0-7): một chỗ duy nhất đổi mã máy
// (`pending`, `normal`, `employee`, `auth.login_succeeded`, `2026-12-15`, `18:00:00`) thành chữ cho người đọc.
// Mã chưa có bản dịch thì trả nguyên mã — thà thấy mã còn hơn thấy ô trống.

/** Trạng thái lịch đặt sân. Cùng chữ với trang "Lịch đặt của tôi" để khách và nhân viên gọi cùng một tên. */
export const BOOKING_STATUS = Object.freeze({
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  completed: 'Đã chơi xong',
  cancelled: 'Đã huỷ'
});

/** Màu nhãn trạng thái lịch đặt (Tailwind, đủ hai nửa sáng/tối). */
export const BOOKING_STATUS_TONE = Object.freeze({
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  confirmed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  completed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  cancelled: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
});

export const bookingStatusLabel = (status) => BOOKING_STATUS[String(status || '').toLowerCase()] || status || '—';

export const LOYALTY_TIER = Object.freeze({ normal: 'Thường', silver: 'Bạc', gold: 'Vàng', vip: 'VIP' });
export const loyaltyTierLabel = (tier) => LOYALTY_TIER[String(tier || 'normal').toLowerCase()] || tier;

export const ROLE = Object.freeze({
  admin: 'Quản trị',
  branch_manager: 'Quản lý chi nhánh',
  employee: 'Nhân viên',
  customer: 'Khách hàng'
});
export const roleLabel = (role) => ROLE[role] || role || '—';

/** Hành động trong nhật ký kiểm toán — mọi mã backend (`backend/src`) đang ghi. */
export const AUDIT_ACTION = Object.freeze({
  'audit.exported': 'Xuất nhật ký',
  'auth.account_throttled': 'Tạm khoá đăng nhập do sai nhiều lần',
  'auth.login_failed': 'Đăng nhập thất bại',
  'auth.login_succeeded': 'Đăng nhập thành công',
  'auth.logout': 'Đăng xuất',
  'auth.password_changed': 'Đổi mật khẩu',
  'auth.password_reset_requested': 'Yêu cầu đặt lại mật khẩu',
  'auth.password_reset_completed': 'Đặt lại mật khẩu',
  'auth.session_revoked': 'Đăng xuất một thiết bị',
  'booking.created': 'Tạo lịch đặt',
  'booking.updated': 'Sửa lịch đặt',
  'booking.confirmed': 'Xác nhận lịch đặt',
  'booking.cancelled': 'Huỷ lịch đặt',
  'booking.expired': 'Lịch đặt tự huỷ do quá hạn',
  'competition.session_closed': 'Kết thúc buổi giao lưu',
  'competition.tournament_cancelled': 'Huỷ giải đấu',
  'competition.tournament_finalized': 'Chốt kết quả giải',
  'competition.tournament_unfinalized': 'Mở lại kết quả giải',
  'competition.webhook_rejected': 'Từ chối tin từ dịch vụ thi đấu',
  'competition_fee.created': 'Tạo lệ phí thi đấu',
  'competition_fee.confirmed': 'Xác nhận lệ phí thi đấu',
  'competition_fee.paid_unconfirmed': 'Lệ phí đã trả, chờ xác nhận',
  'competition_fee.refunded_manually': 'Hoàn lệ phí thi đấu thủ công',
  'court.created': 'Thêm sân',
  'court.updated': 'Sửa sân',
  'court.deleted': 'Xoá sân',
  'court.session_opened': 'Mở sân',
  'court.session_closed': 'Đóng sân',
  'court.session_transferred': 'Đổi sân',
  'customer.deleted': 'Xoá khách hàng',
  'customer.merged': 'Gộp khách vào tài khoản',
  'customer.phone_released': 'Nhả số điện thoại khách',
  'employee.created': 'Thêm nhân viên',
  'employee.updated': 'Sửa nhân viên',
  'employee.deleted': 'Xoá nhân viên',
  'extra.created': 'Thêm phụ kiện',
  'extra.updated': 'Sửa phụ kiện',
  'extra.deleted': 'Xoá phụ kiện',
  'goods_receipt.created': 'Nhập hàng',
  'invoice.voided': 'Huỷ hoá đơn',
  'payment.completed': 'Thanh toán xong',
  'payment.pending': 'Chờ thanh toán',
  'payment.discount_applied': 'Giảm giá thủ công',
  'payment.vnpay_declined': 'VNPay từ chối giao dịch',
  'payment.webhook_confirmed': 'Ngân hàng xác nhận tiền về',
  'payment.webhook_rejected': 'Từ chối tin báo tiền về',
  'product.created': 'Thêm sản phẩm',
  'product.updated': 'Sửa sản phẩm',
  'product_category.created': 'Thêm danh mục',
  'product_category.updated': 'Sửa danh mục',
  'product_category.deleted': 'Xoá danh mục',
  'product_variant.created': 'Thêm biến thể sản phẩm',
  'product_variant.updated': 'Sửa biến thể sản phẩm',
  'sales_order.created': 'Tạo đơn bán',
  'sales_order.placed_online': 'Khách đặt đơn online',
  'sales_order.cancelled': 'Huỷ đơn bán',
  'sales_order.cancelled_by_customer': 'Khách huỷ đơn',
  'sales_order.expired_unpaid': 'Đơn tự huỷ do chưa thanh toán',
  'sales_order.abandoned_released': 'Nhả hàng của đơn bỏ dở',
  'sales_order_line.added': 'Thêm hàng vào đơn',
  'sales_order_line.removed': 'Bỏ hàng khỏi đơn',
  'session_extra.added': 'Thêm nước/phụ kiện cho sân',
  'session_extra.returned': 'Trả đồ dư',
  'setting.updated': 'Đổi cài đặt',
  'stock_movement.adjusted': 'Điều chỉnh kho',
  'supplier.created': 'Thêm nhà cung cấp',
  'supplier.updated': 'Sửa nhà cung cấp',
  'supplier.deleted': 'Xoá nhà cung cấp',
  'voucher.created': 'Tạo mã giảm giá',
  'voucher.updated': 'Sửa mã giảm giá'
});
export const auditActionLabel = (action) => AUDIT_ACTION[action] || action || '—';

/** Loại đối tượng bị tác động trong nhật ký. */
export const TARGET_TYPE = Object.freeze({
  booking: 'Lịch đặt', court: 'Sân', court_session: 'Phiên chơi', session: 'Phiên chơi', customer: 'Khách hàng',
  employee: 'Nhân viên', user: 'Tài khoản', extra: 'Phụ kiện', invoice: 'Hoá đơn', payment: 'Thanh toán',
  product: 'Sản phẩm', product_category: 'Danh mục', product_variant: 'Biến thể', sales_order: 'Đơn bán',
  setting: 'Cài đặt', supplier: 'Nhà cung cấp', voucher: 'Mã giảm giá', goods_receipt: 'Phiếu nhập',
  stock_movement: 'Kho', branch: 'Chi nhánh', session_extra: 'Nước/phụ kiện của sân', sales_order_line: 'Dòng đơn bán',
  competition_fee: 'Lệ phí thi đấu', audit_log: 'Nhật ký'
});
export const targetLabel = (type, id) => {
  if (!type) return '—';
  const name = TARGET_TYPE[type] || type;
  return id ? `${name} #${id}` : name;
};

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Ngày lịch `YYYY-MM-DD` (không múi giờ) → `T3 15/12/2026`. Giá trị lạ thì trả nguyên. */
export function formatBookingDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return value || '—';
  const [, y, mo, d] = m;
  const weekday = WEEKDAY[new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d))).getUTCDay()];
  return `${weekday} ${d}/${mo}/${y}`;
}

/** Giờ `HH:mm[:ss]` → `HH:mm` (bỏ giây). */
export const formatClock = (value) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : value || '';
};

/** Khung giờ `18:00 – 20:00`. */
export const formatTimeRange = (start, end) => `${formatClock(start)} – ${formatClock(end)}`;

/** Tiền đầy đủ `60.000đ` (không viết tắt, không `₫` đứng trước). Không có số thì `0đ`. */
export function formatMoney(value) {
  const n = Number(value);
  return `${(Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN')}đ`;
}

import { describe, test, expect } from 'vitest';
import {
  bookingStatusLabel, loyaltyTierLabel, roleLabel, auditActionLabel, AUDIT_ACTION, targetLabel,
  formatBookingDate, formatClock, formatTimeRange, formatMoney
} from './displayLabels';

// Mọi mã hành động mà backend/src đang ghi vào nhật ký (grep `action:` ngày 2026-12-15).
// Thêm mã mới ở backend thì thêm vào đây và vào AUDIT_ACTION, nếu không giao diện sẽ hiện mã máy.
const BACKEND_ACTIONS = `audit.exported auth.account_throttled auth.login_failed auth.login_succeeded auth.logout auth.password_changed
auth.password_reset_requested auth.password_reset_completed auth.session_revoked booking.cancelled booking.confirmed booking.created
booking.expired booking.updated competition.session_closed competition.tournament_cancelled competition.tournament_finalized
competition.tournament_unfinalized competition.webhook_rejected competition_fee.confirmed competition_fee.created
competition_fee.paid_unconfirmed competition_fee.refunded_manually court.created court.deleted court.session_closed
court.session_opened court.session_transferred court.updated customer.deleted customer.merged customer.phone_released
employee.created employee.deleted employee.updated extra.created extra.deleted extra.updated goods_receipt.created invoice.voided
payment.completed payment.pending payment.discount_applied payment.vnpay_declined payment.webhook_confirmed payment.webhook_rejected
product.created product.updated product_category.created product_category.deleted product_category.updated product_variant.created
product_variant.updated sales_order.abandoned_released sales_order.cancelled sales_order.cancelled_by_customer sales_order.created
sales_order.expired_unpaid sales_order.placed_online sales_order_line.added sales_order_line.removed session_extra.added
session_extra.returned setting.updated stock_movement.adjusted supplier.created supplier.deleted supplier.updated voucher.created
voucher.updated`.split(/\s+/);

describe('nhãn', () => {
  test('trạng thái lịch đặt: chữ tiếng Việt, nhận cả mã viết hoa', () => {
    expect(bookingStatusLabel('pending')).toBe('Chờ xác nhận');
    expect(bookingStatusLabel('CONFIRMED')).toBe('Đã xác nhận');
    expect(bookingStatusLabel('completed')).toBe('Đã chơi xong');
    expect(bookingStatusLabel('cancelled')).toBe('Đã huỷ');
    expect(bookingStatusLabel('la')).toBe('la');
  });
  test('hạng khách, vai', () => {
    expect(loyaltyTierLabel('normal')).toBe('Thường');
    expect(loyaltyTierLabel(null)).toBe('Thường');
    expect(loyaltyTierLabel('vip')).toBe('VIP');
    expect(roleLabel('employee')).toBe('Nhân viên');
    expect(roleLabel('branch_manager')).toBe('Quản lý chi nhánh');
  });
  test('mọi hành động backend ghi đều có nhãn tiếng Việt', () => {
    const missing = BACKEND_ACTIONS.filter((a) => !AUDIT_ACTION[a]);
    expect(missing).toEqual([]);
    expect(auditActionLabel('auth.login_succeeded')).toBe('Đăng nhập thành công');
    expect(auditActionLabel('x.y')).toBe('x.y');
  });
  test('đối tượng', () => {
    expect(targetLabel('booking', 12)).toBe('Lịch đặt #12');
    expect(targetLabel(null)).toBe('—');
  });
});

describe('định dạng', () => {
  test('ngày lịch có thứ, không lệch múi giờ', () => {
    expect(formatBookingDate('2026-12-15')).toBe('T3 15/12/2026');
    expect(formatBookingDate('2026-12-20')).toBe('CN 20/12/2026');
    expect(formatBookingDate('')).toBe('—');
  });
  test('giờ bỏ giây', () => {
    expect(formatClock('18:00:00')).toBe('18:00');
    expect(formatClock('7:05')).toBe('07:05');
    expect(formatTimeRange('18:00:00', '20:00:00')).toBe('18:00 – 20:00');
  });
  test('tiền đầy đủ, không đ0 / ₫ / K', () => {
    expect(formatMoney(0)).toBe('0đ');
    expect(formatMoney(null)).toBe('0đ');
    expect(formatMoney('4845000')).toBe('4.845.000đ');
    expect(formatMoney(60000.4)).toBe('60.000đ');
  });
});

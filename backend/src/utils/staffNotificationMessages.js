// Nội dung thông báo cho nhân sự (kế hoạch 44, phần B). Hàm thuần, không đọc DB: nhận dòng nhật ký + bảng tra tên
// sân do tầng gọi dựng sẵn, trả `{ title, body, link }`. Chỉ dùng dữ liệu nghiệp vụ trong nhật ký (tên sân, ngày, giờ,
// mã đơn) — không đưa IP, thiết bị, hay giá trị cài đặt vào chuông.
const { slotLabel } = require('./notificationMessages');

const asObject = (v) => (v && typeof v === 'object' ? v : {});
const money = (v) => (Number.isFinite(Number(v)) ? `${Number(v).toLocaleString('vi-VN')}đ` : null);

/**
 * @param {{ action: string, targetId?: number, newValues?: object, oldValues?: object }} log
 * @param {{ courtNames?: Record<number,string> }} ctx
 */
const buildStaffNotification = (log, ctx = {}) => {
  const nv = asObject(log.newValues);
  const ov = asObject(log.oldValues);
  const slot = () => slotLabel({
    courtName: ctx.courtNames?.[nv.courtId ?? ov.courtId],
    bookingDate: nv.bookingDate ?? ov.bookingDate ?? '',
    startTime: nv.startTime ?? ov.startTime ?? '',
    endTime: nv.endTime ?? ov.endTime ?? ''
  });
  const orderRef = log.targetId ? `Đơn #${log.targetId}` : 'Đơn hàng';

  switch (log.action) {
    case 'booking.created':
      return { title: 'Khách đặt sân mới', body: `${slot()} đang chờ xác nhận.`, link: '/bookings' };
    case 'booking.cancelled':
      return { title: 'Khách huỷ lịch đặt sân', body: `${slot()} đã được khách huỷ.`, link: '/bookings' };
    case 'booking.expired':
      return { title: 'Lịch chờ duyệt tự huỷ', body: `${slot()} đã bị huỷ vì quá hạn chờ xác nhận.`, link: '/bookings' };
    case 'sales_order.placed_online':
      return { title: 'Đơn hàng online mới', body: `${orderRef} vừa được đặt${money(nv.total) ? `, tổng ${money(nv.total)}` : ''}.`, link: '/retail?tab=online' };
    case 'sales_order.cancelled_by_customer':
      return { title: 'Khách huỷ đơn hàng', body: `${orderRef} đã được khách huỷ.`, link: '/retail?tab=online' };
    case 'sales_order.expired_unpaid':
      return { title: 'Đơn quá hạn thanh toán', body: `${orderRef} bị huỷ vì chưa chuyển khoản kịp.`, link: '/retail?tab=online' };
    case 'payment.webhook_confirmed':
      return { title: 'Đã nhận chuyển khoản', body: 'Một khoản chuyển khoản vừa được xác nhận tự động.', link: '/retail' };
    case 'invoice.voided':
      return { title: 'Hoá đơn bị huỷ', body: `Hoá đơn #${log.targetId ?? '?'} đã bị huỷ${nv.reason ? ` — ${String(nv.reason).slice(0, 120)}` : ''}.`, link: '/history' };
    case 'payment.discount_applied':
      return { title: 'Giảm giá tay được áp dụng', body: `Một thanh toán vừa được giảm giá tay${money(nv.discount) ? ` ${money(nv.discount)}` : ''}.`, link: '/history' };
    case 'stock_movement.adjusted':
      return { title: 'Điều chỉnh kho', body: 'Số lượng tồn kho vừa được điều chỉnh thủ công.', link: '/accessories' };
    case 'employee.created':
      return { title: 'Thêm nhân viên', body: 'Một tài khoản nhân viên mới vừa được tạo.', link: '/employees' };
    case 'employee.updated':
      return { title: 'Sửa thông tin nhân viên', body: 'Thông tin một nhân viên vừa được thay đổi.', link: '/employees' };
    case 'employee.deleted':
      return { title: 'Xoá nhân viên', body: 'Một tài khoản nhân viên vừa bị xoá.', link: '/employees' };
    case 'payment.webhook_rejected':
      return { title: 'Webhook thanh toán bị từ chối', body: 'Một yêu cầu xác nhận thanh toán không hợp lệ đã bị chặn.', link: '/audit' };
    case 'setting.updated':
      return { title: 'Cài đặt hệ thống đã đổi', body: `Cài đặt "${nv.key || ov.key || '?'}" vừa được cập nhật.`, link: '/audit' };
    case 'auth.password_reset_completed':
      return { title: 'Một mật khẩu vừa được đặt lại', body: 'Có người hoàn tất đặt lại mật khẩu qua email.', link: '/audit' };
    case 'auth.login_failed':
      return { title: 'Đăng nhập thất bại dồn dập', body: `${nv.count || 'Nhiều'} lần đăng nhập thất bại trong ${nv.minutes || 10} phút gần đây.`, link: '/audit?outcome=failure' };
    default:
      return { title: log.action, body: '', link: '/audit' };
  }
};

module.exports = { buildStaffNotification };

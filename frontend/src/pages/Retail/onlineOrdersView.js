// Tab "Đơn online" ở /retail (kế hoạch 71 · E3): logic thuần để quầy xem, thu tiền và huỷ đơn khách đặt online.
// Không đọc DB, không gọi API — test bằng Vitest.

export const CANCEL_REASON_MAX = 255;

/** Đơn chuyển khoản / VNPay: tiền chỉ được ghi nhận qua webhook/IPN, quầy KHÔNG thu tay. */
export const isGatewayOrder = (order) => order?.paymentMethod === 'transfer';

/** Tên cách trả tiền như khách đã chọn. */
export const paymentLabel = (order) => {
  if (!isGatewayOrder(order)) return 'Tiền mặt tại quầy';
  return order?.invoice?.payment?.provider === 'vnpay' ? 'VNPay' : 'Chuyển khoản';
};

const num = (v) => Number(v) || 0;

/** Tạm tính (tổng các dòng), giảm theo voucher, và số phải trả. Đơn chuyển khoản đã có hoá đơn thì lấy theo hoá đơn. */
export const orderAmounts = (order) => {
  const subtotal = (order?.lines || []).reduce((sum, line) => sum + num(line.lineTotal), 0);
  const voucher = num(order?.voucherDiscountAmount);
  const total = order?.invoice ? num(order.invoice.totalAmount) : Math.max(0, subtotal - voucher);
  return { subtotal, voucher, total };
};

/** Thu tiền mặt tại quầy: chỉ đơn tiền mặt còn mở. */
export const canCollectCash = (order) => order?.status === 'open' && !isGatewayOrder(order);

/** Huỷ: mọi đơn còn mở (tiền mặt hoặc chuyển khoản chưa trả). */
export const canCancel = (order) => order?.status === 'open';

/** Kiểm lý do huỷ: bắt buộc, cắt khoảng trắng, ≤ 255 ký tự. Trả { reason } hoặc { error }. */
export const checkCancelReason = (value) => {
  const reason = String(value ?? '').trim();
  if (!reason) return { error: 'Cần ghi lý do huỷ đơn.' };
  if (reason.length > CANCEL_REASON_MAX) return { error: `Lý do tối đa ${CANCEL_REASON_MAX} ký tự.` };
  return { reason };
};

/** "Đơn #12 · Sữa chua x2, Nước suối x1" — dùng trong hộp xác nhận. */
export const orderSummary = (order) => {
  const items = (order?.lines || [])
    .map((line) => `${line.variant?.product?.name || `Sản phẩm #${line.variantId}`} x${line.quantity}`)
    .join(', ');
  return items ? `Đơn #${order.id} · ${items}` : `Đơn #${order?.id}`;
};

/** "M · Trắng" — cỡ và màu của biến thể (bỏ trường trống); không có gì thì chuỗi rỗng. */
export const variantLabel = (variant) => [variant?.size, variant?.color].filter(Boolean).join(' · ');

/** Đơn cũ trước: quầy xử lý theo thứ tự khách đặt. */
export const sortForCounter = (orders) => [...(orders || [])].sort((a, b) => num(a.id) - num(b.id));

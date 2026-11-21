import { isSafeGatewayUrl } from '../../../pages/Orders/vnpayFlow';

// Logic thuần của "giữ chỗ chờ thanh toán" (kế hoạch 59, D3): đếm ngược, chọn khoản đang chờ trả, chuyển sang cổng VNPay, nhãn trạng thái.
// Khoản lệ phí do app chính quản (GET /competition-fees/mine); giữ chỗ do service thi đấu quản (`myHold` trong chi tiết giải / buổi).

/** Còn bao nhiêu mili giây tới hạn giữ chỗ (≥ 0). `expiresAt` hỏng → 0. */
export const holdRemainingMs = (expiresAt, now = Date.now()) => {
  const t = new Date(expiresAt).getTime();
  return Number.isFinite(t) ? Math.max(0, t - now) : 0;
};

/** 125000 ms → "02:05" (làm tròn LÊN giây để không hiện 00:00 khi còn vài trăm ms). */
export const countdownText = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Người xem là người bấm đăng ký và còn hạn → giữ chỗ cần trả. Đồng đội được thêm vào (isOwner=false) không phải trả. */
export const payableHold = (myHold, now = Date.now()) => (myHold && myHold.isOwner && holdRemainingMs(myHold.expiresAt, now) > 0 ? myHold : null);

/** Trong danh sách khoản của tôi: khoản đang chờ trả cho đúng giải / buổi này (mới nhất, còn hạn). */
export const pendingFeeFor = (fees, kind, targetId, now = Date.now()) =>
  (fees || []).find((f) => f.kind === kind && String(f.targetId) === String(targetId) && f.status === 'pending' && holdRemainingMs(f.expiresAt, now) > 0) || null;

/** URL cổng chỉ dùng khi đúng https + vnpayment.vn; không thì null (không tin URL tuỳ ý). */
export const safePaymentUrl = (url) => (url && isSafeGatewayUrl(url) ? url : null);

export const FEE_STATUS = {
  pending: { tone: 'amber', text: 'Chờ thanh toán' },
  paid: { tone: 'sky', text: 'Đã nhận tiền, đang xác nhận chỗ' },
  confirmed: { tone: 'emerald', text: 'Đã thanh toán & đăng ký' },
  paid_unconfirmed: { tone: 'rose', text: 'Đã nhận tiền nhưng chưa giữ được chỗ — liên hệ quầy để hoàn tiền' },
  expired: { tone: 'slate', text: 'Hết hạn giữ chỗ' },
  cancelled: { tone: 'slate', text: 'Đã huỷ' }
};
export const feeStatusInfo = (status) => FEE_STATUS[status] || { tone: 'slate', text: String(status || '') };

/** Câu hiển thị trạng thái "giữ chỗ" của CHÍNH MÌNH ở khung đăng ký. */
export const holdBanner = (hold, now = Date.now()) => {
  const left = holdRemainingMs(hold.expiresAt, now);
  return { left, text: left > 0 ? `Đang giữ chỗ cho bạn — thanh toán trong ${countdownText(left)} để hoàn tất đăng ký` : 'Giữ chỗ đã hết hạn — đăng ký lại nếu còn chỗ' };
};

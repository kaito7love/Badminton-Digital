// Logic thuần của luồng VNPay phía khách (kế hoạch 57, M1) — tách ra để test không cần DOM.

/** Câu giải thích cho mã `vnp_ResponseCode` hay gặp khi cổng báo KHÔNG thành công. */
const GATEWAY_MESSAGES = {
  '07': 'Giao dịch bị nghi ngờ gian lận, ngân hàng tạm chặn.',
  '09': 'Thẻ/tài khoản chưa đăng ký dịch vụ thanh toán trực tuyến.',
  '10': 'Xác thực thông tin thẻ/tài khoản sai quá 3 lần.',
  '11': 'Đã hết thời gian chờ thanh toán.',
  '12': 'Thẻ/tài khoản đang bị khoá.',
  '13': 'Nhập sai mật khẩu xác thực giao dịch (OTP).',
  '24': 'Bạn đã huỷ giao dịch.',
  '51': 'Tài khoản không đủ số dư.',
  '65': 'Tài khoản đã vượt hạn mức giao dịch trong ngày.',
  '75': 'Ngân hàng đang bảo trì.',
  '79': 'Nhập sai mật khẩu thanh toán quá số lần cho phép.'
};

export const gatewayMessage = (code) => GATEWAY_MESSAGES[String(code)] || 'Giao dịch không thành công.';

/**
 * Trạng thái trang kết quả từ phản hồi của `GET /payments/vnpay/return`:
 * - `invalid`  chữ ký sai / không phải của hệ thống → không hiển thị chi tiết;
 * - `paid`     IPN đã xác nhận (nguồn sự thật là DB, không phải tham số trên URL);
 * - `waiting`  cổng báo thành công nhưng IPN chưa tới → hỏi lại sau ít giây;
 * - `failed`   cổng báo không thành công → cho khách thử lại từ trang đơn.
 */
export function returnState(result) {
  if (!result || result.valid !== true) return { kind: 'invalid' };
  // Lệ phí thi đấu (kế hoạch 59): tiền về chưa chắc đã giữ được chỗ — `competitionFeeStatus` mới là sự thật về đăng ký.
  if (result.competitionFeeId) {
    const fee = { feeId: result.competitionFeeId, feeStatus: result.competitionFeeStatus };
    if (result.paid) {
      if (result.competitionFeeStatus === 'confirmed') return { kind: 'paid', ...fee };
      if (result.competitionFeeStatus === 'paid_unconfirmed') return { kind: 'unconfirmed', ...fee };
      return { kind: 'waiting', ...fee }; // đã nhận tiền, đang xác nhận chỗ ở service thi đấu
    }
    if (result.gatewaySuccess) return { kind: 'waiting', ...fee };
    return { kind: 'failed', ...fee, message: gatewayMessage(result.gatewayCode) };
  }
  if (result.paid) return { kind: 'paid', orderId: result.orderId };
  if (result.gatewaySuccess) return { kind: 'waiting', orderId: result.orderId };
  return { kind: 'failed', orderId: result.orderId, message: gatewayMessage(result.gatewayCode) };
}

export const RETURN_POLL_INTERVAL_MS = 3000;
export const RETURN_POLL_MAX_TRIES = 10;

/** Còn nên hỏi lại không: chỉ khi đang `waiting` và chưa quá số lần. */
export const shouldPollAgain = (state, tries) => state.kind === 'waiting' && tries < RETURN_POLL_MAX_TRIES;

/** `?a=1&b=2` → { a: '1', b: '2' } (nguyên văn, không tự giải mã thêm lần nữa). */
export function queryToObject(search) {
  const out = {};
  new URLSearchParams(search || '').forEach((value, key) => { out[key] = value; });
  return out;
}

/** Chỉ cho phép chuyển hướng tới đúng cổng thanh toán https — không tin URL tuỳ ý từ phản hồi. */
export function isSafeGatewayUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /(^|\.)vnpayment\.vn$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

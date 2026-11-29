// Kế hoạch 68 (S1): giới hạn đăng nhập SAI theo từng tài khoản — hàm thuần, không đọc DB.
// Limiter theo IP (10 lần/15 phút) không chặn được kẻ dò một tài khoản bằng nhiều IP (botnet, proxy). Limiter này khoá
// theo định danh đã chuẩn hoá, chỉ đếm lần sai, với ngưỡng cao hơn hẳn mức một người thật gõ nhầm — người lạ cố tình
// nhập sai chỉ chặn được tài khoản đó trong 30 phút, và "Quên mật khẩu" vẫn dùng được.
const { looksLikePhone, normalizePhone } = require('./phone');

const ACCOUNT_LOGIN_WINDOW_MS = 30 * 60 * 1000;
const ACCOUNT_LOGIN_MAX_FAILURES = 20;
const ACCOUNT_THROTTLED_MESSAGE = 'Quá nhiều lần thử, vui lòng thử lại sau hoặc dùng Quên mật khẩu.';

/**
 * Khoá của limiter cho một body đăng nhập — cùng cách AuthService.login tìm tài khoản, để `0903 333 333`,
 * `+84903333333` và `0903333333` (hay `A@X.com` và `a@x.com`) đếm chung một bộ đếm. Không có định danh → null
 * (limiter bỏ qua; validator trả 400).
 */
const loginAccountKey = (body) => {
  const raw = String(body?.identifier || body?.email || '').trim();
  if (!raw) return null;
  // Chặn khoá dài vô hạn làm phình bộ nhớ của limiter; validator vẫn từ chối định danh quá dài.
  const bounded = raw.slice(0, 254);
  if (looksLikePhone(bounded)) {
    const phone = normalizePhone(bounded);
    if (phone) return `phone:${phone}`;
  }
  return `email:${bounded.toLowerCase()}`;
};

module.exports = {
  ACCOUNT_LOGIN_WINDOW_MS,
  ACCOUNT_LOGIN_MAX_FAILURES,
  ACCOUNT_THROTTLED_MESSAGE,
  loginAccountKey
};

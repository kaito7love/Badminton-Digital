const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const AuthController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const authAudit = require('../utils/authAudit');
const {
  ACCOUNT_LOGIN_WINDOW_MS,
  ACCOUNT_LOGIN_MAX_FAILURES,
  ACCOUNT_THROTTLED_MESSAGE,
  loginAccountKey
} = require('../utils/loginThrottle');
const { isLockedDemoLoginKey } = require('../utils/demoMode');
const {
  validateLogin,
  validateRegister,
  validateChangePassword,
  validateForgotPassword,
  validateResetPassword,
  validateSessionId
} = require('../validations/authValidation');

// Tạo response chuẩn dùng chung cho mọi limiter — chỉ khác windowMs/limit.
const makeLimiter = (windowMs, limit) => rateLimit({
  windowMs,
  limit,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.',
    errors: null
  }
});

// Chống dò mật khẩu/spam reset: giới hạn theo IP. Đăng nhập có thêm limiter
// theo tài khoản (S1, bên dưới) — chỉ đếm lần sai và ngưỡng cao, để người lạ
// khó lợi dụng nó khoá tài khoản người thật.
const authLimiter = makeLimiter(15 * 60 * 1000, 10);

// Chống spam tạo tài khoản hàng loạt — ngưỡng thấp hơn vì tần suất đăng ký
// thật của 1 IP trong 1 giờ gần như không bao giờ vượt quá 5.
const registerLimiter = makeLimiter(60 * 60 * 1000, 5);

// Refresh token gọi lại nhiều lần là bình thường (mỗi tab/thiết bị tự làm
// mới access token ngầm mỗi ~15 phút), nên ngưỡng cao hơn hẳn — chỉ chặn
// khi có dấu hiệu lạm dụng thật sự (dò refresh token, vòng lặp lỗi client).
const refreshLimiter = makeLimiter(15 * 60 * 1000, 30);

// Kế hoạch 68 (S1): limiter thứ hai cho đăng nhập, khoá theo TÀI KHOẢN (định danh đã chuẩn hoá), chỉ đếm lần sai
// (`skipSuccessfulRequests`: mã < 400 được trả lại lượt). Chặn kẻ dò một tài khoản bằng nhiều IP mà limiter theo IP ở
// trên không thấy. Ngưỡng 20 lần sai/30 phút cao hơn hẳn người thật gõ nhầm; chỉ tài khoản đó bị chặn, tự mở sau
// 30 phút, "Quên mật khẩu" không đi qua limiter này. Câu báo chung, không nói "tài khoản bị khoá" (Q3).
const accountLoginLimiter = rateLimit({
  windowMs: ACCOUNT_LOGIN_WINDOW_MS,
  limit: ACCOUNT_LOGIN_MAX_FAILURES,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  // Kế hoạch 70 (P1): bản demo (DEMO_MODE=true) không khoá các tài khoản demo in sẵn mật khẩu trên trang đăng nhập.
  skip: (req) => {
    const key = loginAccountKey(req.body);
    return !key || isLockedDemoLoginKey(key);
  },
  keyGenerator: (req) => `account:${loginAccountKey(req.body)}`,
  handler: (req, res, _next, options) => {
    authAudit.accountThrottled(req, loginAccountKey(req.body), req.body?.identifier || req.body?.email);
    res.status(options.statusCode).json({ success: false, data: null, message: ACCOUNT_THROTTLED_MESSAGE, errors: null });
  }
});

// Kế hoạch 68 (S2): ai chiếm được một phiên đang mở có thể dò mật khẩu hiện tại qua đổi mật khẩu (sai → 400) rồi đem
// đi dùng nơi khác. Khoá theo người dùng, không theo IP — cả văn phòng chung một IP không ảnh hưởng nhau.
const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  message: {
    success: false,
    data: null,
    message: 'Quá nhiều lần thử, vui lòng thử lại sau ít phút.',
    errors: null
  }
});

// Đăng ký chỉ mở cho khách hàng tự tạo tài khoản. Tài khoản nhân viên vẫn phải
// do admin tạo qua /employees — không để ai tự nâng quyền cho mình ở đây.
router.post('/register', registerLimiter, validateRegister, AuthController.register);
router.post('/login', authLimiter, accountLoginLimiter, validateLogin, AuthController.login);
router.post('/refresh-token', refreshLimiter, AuthController.refreshToken);
router.post('/forgot-password', authLimiter, validateForgotPassword, AuthController.forgotPassword);
router.post('/reset-password', authLimiter, validateResetPassword, AuthController.resetPassword);
router.get('/me', authMiddleware, AuthController.getProfile);
router.post('/logout', authMiddleware, AuthController.logout);
router.get('/sessions', authMiddleware, AuthController.listSessions);
router.post('/sessions/revoke-others', authMiddleware, AuthController.revokeOtherSessions);
router.delete('/sessions/:id', authMiddleware, validateSessionId, AuthController.revokeSession);
router.put('/change-password', authMiddleware, changePasswordLimiter, validateChangePassword, AuthController.changePassword);

module.exports = router;

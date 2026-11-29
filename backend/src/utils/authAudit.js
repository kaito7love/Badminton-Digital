// Nhật ký kiểm toán cho các sự kiện xác thực (kế hoạch 44). Gọi từ authController — không sửa AuthService.
// Mọi hàm nuốt lỗi (AuditService.recordSafe): ghi nhật ký hỏng không được làm hỏng đăng nhập.
const AuditService = require('../services/AuditService');
const { maskIdentifier, createThrottle } = require('./auditHelpers');
const { getRequestContext } = require('./requestContext');

// Cùng (định danh đã che, IP) chỉ ghi một dòng thất bại mỗi phút: kẻ dò mật khẩu không thể lấp đầy bảng nhật ký.
const shouldLogFailure = createThrottle({ windowMs: 60 * 1000 });

const loginSucceeded = (req, user) => AuditService.recordSafe({
  actor: { id: user.id },
  action: 'auth.login_succeeded',
  targetType: 'user',
  targetId: user.id,
  newValues: { role: user.role || null },
  requestId: req.requestId
});

/** @param {Error} error lỗi từ AuthService.login: 401 sai thông tin, 403 bị khoá; mã khác (400 thiếu ô nhập) không ghi. */
const loginFailed = async (req, identifier, error) => {
  const reason = error?.statusCode === 401 ? 'bad_credentials' : error?.statusCode === 403 ? 'disabled' : null;
  if (!reason) return null;
  const masked = maskIdentifier(identifier);
  if (!shouldLogFailure(`${masked}|${getRequestContext().ip || ''}|${reason}`)) return null;
  return AuditService.recordSafe({
    actor: null,
    action: 'auth.login_failed',
    targetType: 'user',
    targetId: null,
    newValues: { identifier: masked, reason },
    requestId: req.requestId,
    outcome: 'failure'
  });
};

// Kế hoạch 68 (S1): một tài khoản bị chặn đăng nhập vì quá nhiều lần sai. Mỗi tài khoản chỉ ghi một dòng cho mỗi lần
// bị chặn (cửa sổ 30 phút), dù kẻ dò còn gửi tiếp bao nhiêu yêu cầu. Định danh được che như auth.login_failed.
const shouldLogThrottle = createThrottle({ windowMs: 30 * 60 * 1000 });

const accountThrottled = (req, accountKey, identifier) => {
  if (!shouldLogThrottle(String(accountKey))) return Promise.resolve(null);
  return AuditService.recordSafe({
    actor: null,
    action: 'auth.account_throttled',
    targetType: 'user',
    targetId: null,
    newValues: { identifier: maskIdentifier(identifier) },
    requestId: req.requestId,
    outcome: 'failure'
  });
};

const simple = (req, action, userId, newValues = null) => AuditService.recordSafe({
  actor: req.user || (userId ? { id: userId } : null),
  action,
  targetType: 'user',
  targetId: userId || req.user?.id || null,
  newValues,
  requestId: req.requestId
});

module.exports = { loginSucceeded, loginFailed, accountThrottled, simple };

'use strict';

/**
 * Log có cấu trúc của backend (kế hoạch 57, M3): pino, mỗi dòng là một JSON có `level`, `time`, `msg`, `requestId`.
 * Cùng thư viện với services/competition-service nên hai bên đọc/lọc log giống nhau.
 *
 * - `LOG_LEVEL` (mặc định `info`; `silent` khi NODE_ENV=test để test không ồn — đặt LOG_LEVEL để bật lại).
 * - `requestId` tự gắn vào mọi dòng log nằm trong một request (qua AsyncLocalStorage của requestContext), nên
 *   không phải truyền `req` xuống từng service — khớp với header `X-Request-Id` mà khách/nhân viên báo khi gặp lỗi.
 * - Không bao giờ ghi bí mật: khoá nhạy cảm bị che ở MỌI độ sâu một cấp (`*.password`…) và ở gốc.
 *   Quy ước còn lại cho người viết: không log nguyên `req`, `err.parent.sql`, `err.errors[].instance`; email/SĐT đi qua `maskEmail`/`maskPhone`.
 */

const pino = require('pino');
const { getRequestContext } = require('./requestContext');

const SENSITIVE_KEYS = ['password', 'passwordHash', 'newPassword', 'oldPassword', 'currentPassword', 'token', 'accessToken', 'refreshToken', 'authorization', 'cookie', 'secret', 'hashSecret', 'vnp_SecureHash', 'x-webhook-secret'];
// Che ở gốc và ở một cấp lồng nhau (`{ body: { password } }`, `{ headers: { authorization } }`).
const REDACT_PATHS = [...SENSITIVE_KEYS, ...SENSITIVE_KEYS.map((key) => `*.${key}`), ...SENSITIVE_KEYS.map((key) => `*.*.${key}`)];

const resolveLevel = (env = process.env) => {
  if (env.LOG_LEVEL) return env.LOG_LEVEL;
  return env.NODE_ENV === 'test' ? 'silent' : 'info';
};

const createLogger = (env = process.env, destination = undefined) => pino({
  level: resolveLevel(env),
  base: { service: 'badminton-backend', version: env.GIT_COMMIT || env.RENDER_GIT_COMMIT || undefined },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (label) => ({ level: label }) },
  redact: { paths: REDACT_PATHS, censor: '[ẩn]' },
  mixin: () => {
    const { requestId } = getRequestContext();
    return requestId ? { requestId } : {};
  }
}, destination);

/** `nam.nguyen@gmail.com` → `n***@gmail.com`. Không phải email hợp lệ → `[email?]`. */
const maskEmail = (email) => {
  const match = /^([^@\s]+)@([^@\s]+)$/.exec(String(email || '').trim());
  return match ? `${match[1][0]}***@${match[2]}` : '[email?]';
};

/** `0903333333` → `090***3333`: giữ 3 số đầu (nhà mạng) và 4 số cuối để đối chiếu, che phần giữa. */
const maskPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 8 ? `${digits.slice(0, 3)}***${digits.slice(-4)}` : '[sdt?]';
};

/**
 * Chỉ những gì an toàn và đủ để điều tra từ một lỗi: tên, thông báo, mã DB, stack. Tuyệt đối không đưa nguyên `err`:
 * lỗi Sequelize mang `instance` (cả bản ghi, có `passwordHash`) và câu SQL kèm tham số.
 */
const errorFields = (err) => ({
  errName: err?.name || 'Error',
  errMessage: err?.message || String(err),
  ...(err?.parent?.code || err?.original?.code ? { dbCode: err.parent?.code || err.original?.code } : {}),
  ...(err?.stack ? { stack: err.stack } : {})
});

const logger = createLogger();

module.exports = logger;
module.exports.createLogger = createLogger;
module.exports.resolveLevel = resolveLevel;
module.exports.maskEmail = maskEmail;
module.exports.maskPhone = maskPhone;
module.exports.errorFields = errorFields;
module.exports.REDACT_PATHS = REDACT_PATHS;

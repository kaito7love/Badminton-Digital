// Bối cảnh của request hiện tại (IP, thiết bị) cho nhật ký kiểm toán (kế hoạch 44).
//
// AsyncLocalStorage đi theo chuỗi `await` của chính request nên `AuditService.record` đọc được IP/user-agent mà
// 55 chỗ đang gọi nó không phải sửa. Ngoài request (vòng quét nền, script) không có store → cột để trống.
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

const MAX_UA = 255;

/** Chạy `fn` trong bối cảnh của `req`. `req.ip` đã tính theo TRUST_PROXY_HOPS (xem utils/serverConfig). */
const runWithRequest = (req, fn) => {
  const userAgent = req.get ? req.get('user-agent') : req.headers?.['user-agent'];
  return storage.run({
    ip: req.ip ? String(req.ip).slice(0, 45) : null,
    userAgent: userAgent ? String(userAgent).slice(0, MAX_UA) : null
  }, fn);
};

const getRequestContext = () => storage.getStore() || { ip: null, userAgent: null };

module.exports = { runWithRequest, getRequestContext };

// Bối cảnh của request hiện tại (IP, thiết bị) cho nhật ký kiểm toán (kế hoạch 44).
//
// AsyncLocalStorage đi theo chuỗi `await` của chính request nên `AuditService.record` đọc được IP/user-agent mà
// 55 chỗ đang gọi nó không phải sửa. Ngoài request (vòng quét nền, script) không có store → cột để trống.
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

const MAX_UA = 255;

// Node trả IPv4 dạng IPv6-ánh-xạ (`::ffff:127.0.0.1`) khi nghe trên socket kép — bỏ tiền tố để lọc/đọc theo IPv4 quen thuộc.
const normalizeIp = (ip) => String(ip).replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i, '$1').slice(0, 45);

/** Chạy `fn` trong bối cảnh của `req`. `req.ip` đã tính theo TRUST_PROXY_HOPS (xem utils/serverConfig). */
const runWithRequest = (req, fn) => {
  const userAgent = req.get ? req.get('user-agent') : req.headers?.['user-agent'];
  return storage.run({
    requestId: req.requestId || null,
    ip: req.ip ? normalizeIp(req.ip) : null,
    userAgent: userAgent ? String(userAgent).slice(0, MAX_UA) : null
  }, fn);
};

const getRequestContext = () => storage.getStore() || { requestId: null, ip: null, userAgent: null };

module.exports = { runWithRequest, getRequestContext };

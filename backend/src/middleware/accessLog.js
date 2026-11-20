'use strict';

const logger = require('../utils/logger');

/**
 * Một dòng log cho mỗi request API (kế hoạch 57, M3): phương thức, đường dẫn (KHÔNG query — SSE mang token ở `?token=`),
 * mã trạng thái, thời gian, id người dùng. Không body, không header, không IP (IP đã nằm trong nhật ký kiểm toán).
 * 2xx/3xx = info, 4xx = warn, 5xx = error. Chỉ `/api/`; file tĩnh của frontend không log. `/health` ở mức debug.
 */
const accessLog = (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const path = String(req.originalUrl || req.url || '').split('?')[0];
    if (!path.startsWith('/api/') && path !== '/health') return;
    const status = res.statusCode;
    const level = path.endsWith('/health') ? 'debug' : status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    logger[level]({
      method: req.method,
      path,
      status,
      ms: Math.round((Number(process.hrtime.bigint() - started) / 1e6) * 10) / 10,
      userId: req.user?.id,
      branchId: req.branchId
    }, 'request');
  });
  next();
};

module.exports = accessLog;

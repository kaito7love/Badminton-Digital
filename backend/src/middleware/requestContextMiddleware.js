const { randomUUID } = require('crypto');
const { runWithRequest } = require('../utils/requestContext');

const requestContextMiddleware = (req, res, next) => {
  req.requestId = req.headers['x-request-id'] || randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  // IP + thiết bị cho nhật ký kiểm toán (kế hoạch 44): AuditService.record đọc lại qua AsyncLocalStorage.
  runWithRequest(req, next);
};

module.exports = requestContextMiddleware;

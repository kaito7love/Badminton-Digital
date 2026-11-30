const express = require('express');
const rateLimit = require('express-rate-limit');
const { createAssistantClient } = require('./client');

// Cổng nối /api/v1/assistant/* → assistant-service /v1/* (kế hoạch 77 §2).
//  - GET  /status: công khai, không gọi service — `enabled` (có cấu hình) + `available` (ngắt mạch đang đóng).
//  - POST /chat:   JWT của app chính → ngữ cảnh chi nhánh → nhân viên (đợt 1: trợ lý vận hành) hoặc khách (đợt 2: trợ lý thi đấu,
//                  không có chi nhánh — khách gửi X-Branch-Id thì branchContextMiddleware đã trả 403) → giới hạn theo tài khoản → chuyển sang service
//                  kèm CHÍNH header Authorization của người dùng (service dùng nó gọi lại API app chính, nên mọi luật vai trò /
//                  chi nhánh vẫn do app chính quyết) + secret chung + id/vai trò/chi nhánh đã xác thực.
// Service chết / chậm / cấu hình sai → 503/504; phần còn lại của app không bị ảnh hưởng.
// 401 từ service (secret lệch) đổi thành 502: trả nguyên 401 thì apiClient ở trình duyệt tưởng phiên đăng nhập hết hạn.

const STAFF_ROLES = ['admin', 'branch_manager', 'employee'];
const ALLOWED_ROLES = [...STAFF_ROLES, 'customer'];
const PASS_CODES = new Set([200, 400, 403, 429, 500, 503]);

const fail = (res, status, message, code) =>
  res.status(status).json({ success: false, data: null, message, errors: null, ...(code ? { code } : {}) });

const createAssistantGatewayRouter = ({ config, client: givenClient = null, middlewares = null, userLimiter = null, logger = console }) => {
  const client = givenClient || createAssistantClient({ logger });
  const mw = middlewares || {
    auth: require('../../middleware/authMiddleware'),
    branch: require('../../middleware/branchContextMiddleware')
  };
  // 20 tin / 10 phút / tài khoản — chặn spam trước khi tốn lượt của nhà cung cấp AI. Trần theo ngày nằm ở service (DB).
  const limiter =
    userLimiter ||
    rateLimit({
      windowMs: 10 * 60 * 1000,
      limit: 20,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => `assistant:user:${req.user.id}`,
      handler: (req, res) => fail(res, 429, 'Bạn hỏi hơi nhanh, đợi vài phút rồi hỏi tiếp nhé.', 'ASSISTANT_RATE_LIMITED')
    });

  const router = express.Router();

  router.get('/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      data: { enabled: Boolean(config.enabled), available: Boolean(config.enabled) && !client.state().open },
      message: 'OK',
      errors: null
    });
  });

  router.post(
    '/chat',
    (req, res, next) => (config.enabled ? next() : fail(res, 503, 'Trợ lý ảo chưa được bật.', 'ASSISTANT_DISABLED')),
    mw.auth,
    mw.branch,
    (req, res, next) => {
      const role = req.user && req.user.role && req.user.role.name;
      if (!ALLOWED_ROLES.includes(role)) return fail(res, 403, 'Trợ lý không dành cho tài khoản này.', 'ASSISTANT_FORBIDDEN');
      return next();
    },
    limiter,
    async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return fail(res, 400, 'Dữ liệu gửi lên không hợp lệ.', 'ASSISTANT_BAD_REQUEST');
      const headers = {
        'Content-Type': 'application/json',
        Authorization: req.headers.authorization,
        'X-Assistant-Secret': config.sharedSecret,
        'X-User-Id': String(req.user.id),
        'X-User-Role': req.user.role.name
      };
      if (req.branchId) headers['X-Branch-Id'] = String(req.branchId);
      if (req.requestId) headers['X-Request-Id'] = String(req.requestId);

      const abort = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abort.abort();
      });
      let upstream;
      try {
        upstream = await client.request({
          url: `${config.serviceUrl}/v1/chat`,
          method: 'POST',
          headers,
          body: JSON.stringify({ message: req.body.message, history: req.body.history }),
          signal: abort.signal
        });
      } catch (err) {
        if (abort.signal.aborted) return undefined;
        return fail(res, err.statusCode || 503, err.message, err.code || 'ASSISTANT_UNAVAILABLE');
      }
      let body = null;
      try {
        body = await upstream.json();
      } catch {
        body = null;
      }
      if (upstream.status === 401) {
        logger.warn('[assistant] Service từ chối secret của gateway (401) — kiểm ASSISTANT_SHARED_SECRET ở hai bên.');
        return fail(res, 502, 'Trợ lý đang cấu hình sai, báo quản trị viên.', 'ASSISTANT_AUTH_FAILED');
      }
      if (!body || !PASS_CODES.has(upstream.status)) {
        return fail(res, 502, 'Trợ lý trả lời không hợp lệ.', 'ASSISTANT_BAD_GATEWAY');
      }
      return res.status(upstream.status).json(body);
    }
  );

  router.use((req, res) => fail(res, 404, 'Không tìm thấy endpoint.'));
  return router;
};

module.exports = { createAssistantGatewayRouter, STAFF_ROLES };

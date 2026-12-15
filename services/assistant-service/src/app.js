// HTTP của assistant-service (kế hoạch 77). Chỉ gateway của app chính gọi vào (nghe 127.0.0.1 + secret chung).
//   POST /v1/chat   { message, history } → { reply, sources, toolsUsed }
//   GET  /health
// Log mỗi lượt: requestId, user id số, vai trò, nhà cung cấp, model, số lần gọi model, token, công cụ, thời gian —
// KHÔNG ghi nội dung câu hỏi / trả lời, KHÔNG ghi token của người dùng.
const crypto = require('crypto');
const express = require('express');
const { runChat, BudgetExceededError } = require('./core/loop');
const { buildSystemPrompt } = require('./core/prompt');
const { STAFF, CUSTOMER } = require('./tools/registry');
const { ProviderError, ProviderQuotaError } = require('./providers');

const LINK_LABELS = {
  // Đúng tên trên menu (frontend/src/layouts/SidebarLayout.jsx).
  '/dashboard': 'Dashboard',
  '/reports': 'Báo Cáo',
  '/accessories': 'Dịch Vụ & Kho',
  '/bookings': 'Đặt Sân',
  '/courts': 'Quản Lý Sân',
  '/history': 'Lịch Sử',
  // Đợt 2 (khách)
  '/thi-dau': 'Thi đấu',
  '/my-tournaments': 'Giải của tôi',
  '/my-rating': 'Điểm trình của tôi'
};

const ok = (res, data, message = 'OK') => res.json({ success: true, data, message, errors: null });
const fail = (res, status, message, code, errors = null) =>
  res.status(status).json({ success: false, data: null, message, errors, ...(code ? { code } : {}) });

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const timeIn = (date, timezone) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);

/** Kiểm body của /v1/chat. Trả mảng lỗi [{ field, message }] (rỗng = hợp lệ). Pure, có test. */
const validateChatBody = (body, limits) => {
  const errors = [];
  if (!body || typeof body !== 'object') return [{ field: 'body', message: 'Thiếu nội dung' }];
  const { message, history } = body;
  if (typeof message !== 'string' || !message.trim()) errors.push({ field: 'message', message: 'Câu hỏi trống' });
  else if (message.length > limits.maxMessageChars) errors.push({ field: 'message', message: `Câu hỏi dài quá ${limits.maxMessageChars} ký tự` });
  if (history !== undefined) {
    if (!Array.isArray(history) || history.length > 40) errors.push({ field: 'history', message: 'Lịch sử không hợp lệ' });
    else if (history.some((h) => !h || !['user', 'assistant'].includes(h.role) || typeof h.text !== 'string' || h.text.length > 8000)) {
      errors.push({ field: 'history', message: 'Lịch sử không hợp lệ' });
    }
  }
  return errors;
};

const createApp = ({ config, provider, usage, appClient, logger, now = () => new Date() }) => {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));

  app.get('/health', async (req, res) => {
    try {
      await usage.ping();
      return res.json({ status: 'ok', provider: provider.name, version: config.version });
    } catch {
      return res.status(503).json({ status: 'db_unavailable' });
    }
  });

  // Chỉ gateway (biết secret chung) được gọi.
  app.use('/v1', (req, res, next) => {
    if (!safeEqual(req.headers['x-assistant-secret'], config.sharedSecret)) return fail(res, 401, 'Không có quyền gọi trợ lý.', 'ASSISTANT_UNAUTHORIZED');
    return next();
  });

  app.post('/v1/chat', async (req, res) => {
    const started = Date.now();
    const requestId = String(req.headers['x-request-id'] || crypto.randomUUID()).slice(0, 100);
    const authorization = req.headers.authorization || '';
    const userId = Number(req.headers['x-user-id']);
    const role = String(req.headers['x-user-role'] || '');
    const branchHeader = req.headers['x-branch-id'];
    const branchId = branchHeader ? Number(branchHeader) : null;

    if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization) || !Number.isInteger(userId) || userId < 1) {
      return fail(res, 400, 'Thiếu thông tin người dùng.', 'ASSISTANT_BAD_REQUEST');
    }
    if (branchHeader && (!Number.isInteger(branchId) || branchId < 1)) return fail(res, 400, 'X-Branch-Id không hợp lệ.', 'ASSISTANT_BAD_REQUEST');
    // Đợt 1: trợ lý vận hành cho nhân viên. Đợt 2: trợ lý thi đấu cho khách (bộ công cụ và prompt riêng theo vai trò).
    if (!STAFF.includes(role) && !CUSTOMER.includes(role)) return fail(res, 403, 'Trợ lý không dành cho tài khoản này.', 'ASSISTANT_FORBIDDEN');
    // Khách không có ngữ cảnh chi nhánh (luật của app chính): không bao giờ nhận X-Branch-Id cho khách.
    if (CUSTOMER.includes(role) && branchHeader) return fail(res, 400, 'Khách không chọn chi nhánh.', 'ASSISTANT_BAD_REQUEST');
    const errors = validateChatBody(req.body, config.limits);
    if (errors.length) return fail(res, 400, 'Dữ liệu gửi lên không hợp lệ.', 'ASSISTANT_BAD_REQUEST', errors);

    const logBase = { requestId, userId, role, provider: provider.name, model: provider.model };
    try {
      if (!(await usage.reserveUserMessage(userId, config.limits.userMessagesPerDay))) {
        logger.info({ ...logBase, outcome: 'user_limit' }, 'assistant chat');
        return fail(res, 429, 'Hôm nay bạn đã hỏi đủ số lượt cho phép, mai quay lại nhé.', 'ASSISTANT_USER_LIMIT');
      }
      const date = now();
      const today = usage.today();
      const system = buildSystemPrompt({ role, today, nowTime: timeIn(date, config.timezone), timezone: config.timezone, branchId });
      const result = await runChat({
        provider,
        usage,
        limits: config.limits,
        system,
        role,
        ctx: { authorization, branchId, requestId },
        app: appClient,
        today,
        timezone: config.timezone,
        history: req.body.history,
        message: req.body.message.trim()
      });
      logger.info(
        {
          ...logBase,
          outcome: 'ok',
          modelCalls: result.modelCalls,
          inputTokens: result.tokens.input,
          outputTokens: result.tokens.output,
          tools: result.toolsUsed.map((t) => `${t.name}${t.ok ? '' : '!'}`),
          ms: Date.now() - started
        },
        'assistant chat'
      );
      return ok(res, {
        reply: result.reply,
        sources: result.links.map((path) => ({ path, label: LINK_LABELS[path] || path })),
        toolsUsed: result.toolsUsed.map((t) => t.name)
      });
    } catch (err) {
      const outcome = err instanceof BudgetExceededError ? 'budget' : err instanceof ProviderQuotaError ? 'quota' : err instanceof ProviderError ? 'provider_error' : 'error';
      const fields = { ...logBase, outcome, ms: Date.now() - started };
      if (outcome === 'error') logger.error({ ...fields, err: { name: err && err.name, message: err && err.message, stack: err && err.stack } }, 'assistant chat');
      else logger.warn({ ...fields, status: err.status }, 'assistant chat');
      if (outcome === 'budget') return fail(res, 429, 'Hôm nay trợ lý đã hết lượt, mai quay lại nhé.', 'ASSISTANT_BUDGET');
      if (outcome === 'quota') return fail(res, 429, 'Trợ lý đang hết lượt, bạn thử lại sau ít phút.', 'ASSISTANT_QUOTA');
      if (outcome === 'provider_error') return fail(res, 503, 'Trợ lý đang bận, bạn thử lại sau.', 'ASSISTANT_PROVIDER');
      return fail(res, 500, 'Trợ lý gặp lỗi, bạn thử lại sau.', 'ASSISTANT_ERROR');
    }
  });

  app.use((req, res) => fail(res, 404, 'Không tìm thấy.', 'NOT_FOUND'));
  // Body JSON hỏng / quá lớn.
  app.use((err, req, res, _next) => fail(res, err.status && err.status < 500 ? err.status : 500, 'Yêu cầu không hợp lệ.', 'ASSISTANT_BAD_REQUEST'));
  return app;
};

module.exports = { createApp, validateChatBody, LINK_LABELS };

const express = require('express');
const rateLimit = require('express-rate-limit');
const { randomUUID } = require('crypto');
const { matchRoute } = require('./routeMap');
const { resolvePrincipal } = require('./roleScopes');
const { signServiceToken } = require('./serviceToken');
const { createCompetitionClient } = require('./client');
const { createStreamGuard } = require('./streamGuard');
const { isVnpayEnabled } = require('../../utils/paymentConfig');

// Cổng nối /api/v1/competition/* → competition-service /v1/* (docs/02 mục 5).
//  1. tính năng chưa cấu hình → 503 COMPETITION_DISABLED (phần còn lại của app không bị ảnh hưởng);
//  2. đường không nằm trong danh sách cho phép → 404 ngay tại đây;
//  3. xác thực bằng chính JWT của app chính (đường SSE nhận ?token= như /realtime/stream), áp ngữ cảnh chi nhánh;
//  4. đổi sang service token ES256 theo vai trò và chuyển tiếp nguyên trạng (envelope, status, ETag).
// Chỉ vài GET công khai được vào mà không cần đăng nhập — bảng xếp hạng, hồ sơ công khai và trang xem giải / buổi giao lưu
// `/public/*` (plan 27) — có giới hạn tần suất; luồng SSE công khai còn bị giới hạn số luồng mở mỗi địa chỉ.

const PASS_HEADERS = ['content-type', 'etag', 'idempotent-replayed', 'retry-after'];
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH']);

const fail = (res, status, message, code) =>
  res.status(status).json({ success: false, data: null, message, errors: null, ...(code ? { code } : {}) });

// Đường đăng ký / rút của khách (cùng đường service đã có): POST tạo giữ chỗ nếu có phí, DELETE bỏ giữ chỗ.
const FEE_ROUTES = [
  { re: /^\/me\/tournaments\/([^/]+)\/entries$/, kind: 'tournament' },
  { re: /^\/me\/sessions\/([^/]+)\/signup$/, kind: 'session' }
];
const matchFeeAction = (method, path) => {
  if (method !== 'POST' && method !== 'DELETE') return null;
  for (const { re, kind } of FEE_ROUTES) {
    const m = re.exec(path);
    if (m) return { kind, targetId: m[1], method };
  }
  return null;
};

const applyFee = async ({ feeService, feeAction, req, payload }) => {
  const customerId = req.user.customer.id;
  if (feeAction.method === 'DELETE') {
    await feeService.cancelPending({ customerId, kind: feeAction.kind, targetId: feeAction.targetId });
    return payload;
  }
  let json;
  try { json = JSON.parse(payload.toString('utf8')); } catch { return payload; }
  if (!json || !json.data || !json.data.myHold) return payload;
  const payment = await feeService.onHoldCreated({ customerId, kind: feeAction.kind, targetId: feeAction.targetId, detail: json.data, ipAddr: req.ip });
  if (!payment) return payload;
  json.data.payment = payment;
  return Buffer.from(JSON.stringify(json));
};

const createGatewayRouter = ({
  config,
  client = createCompetitionClient(),
  middlewares = null,
  publicLimiter = null,
  streamGuard = createStreamGuard(),
  feeService = null,
  logger = console
}) => {
  // Nạp muộn: test không cần kéo cả tầng models (và kết nối DB) khi chỉ thử luồng cổng bằng middleware giả.
  const mw = middlewares || {
    auth: require('../../middleware/authMiddleware'),
    sseAuth: require('../../middleware/sseAuthMiddleware'),
    branch: require('../../middleware/branchContextMiddleware')
  };
  const makeLimiter = (limit) => rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => fail(res, 429, 'Bạn thao tác quá nhanh, thử lại sau ít phút.', 'RATE_LIMITED')
  });
  // BXH / hồ sơ công khai: 120 lần / phút / IP. Trang giải công khai (/public/*) thoáng hơn nhiều: cả sân xem giải bằng điện thoại trên CÙNG Wi-Fi
  // (một IP công khai) — mỗi người vài lần tải mỗi phút — không được bị chặn lẫn nhau (plan 27); chặn lạm dụng đã có ở giới hạn luồng SSE + tổng.
  const limiter = publicLimiter || makeLimiter(120);
  const hubLimiter = publicLimiter || makeLimiter(900);

  const router = express.Router();

  // Giao diện hỏi một lần để biết có hiện menu thi đấu không (plan 25). Công khai, không gọi service: `available` chỉ phản
  // ánh ngắt mạch (đang mở = service vừa lỗi liên tục), còn lỗi thật sẽ lộ ở request thật với mã COMPETITION_UNAVAILABLE.
  router.get('/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      // `paymentsEnabled`: cổng thanh toán online có cấu hình không — tắt thì giao diện vẫn hiện bước trả tiền nhưng khoá nút.
      data: { enabled: Boolean(config.enabled), available: Boolean(config.enabled) && !client.state().open, paymentsEnabled: isVnpayEnabled() },
      message: 'OK',
      errors: null
    });
  });

  router.use((req, res, next) => {
    if (!config.enabled) return fail(res, 503, 'Tính năng thi đấu chưa được bật.', 'COMPETITION_DISABLED');
    const route = matchRoute(req.method, req.path);
    if (!route) return fail(res, 404, 'Không tìm thấy endpoint.');
    req.competitionRoute = route;
    return next();
  });

  router.use((req, res, next) => {
    const route = req.competitionRoute;
    // EventSource không gửi được header: admin đang chọn chi nhánh truyền ?branchId= như /realtime/stream, đổi sang
    // X-Branch-Id để branchContextMiddleware xử lý như mọi request khác (ghi đè header giả: chỉ đường SSE mới nhận query).
    if (route.isStream && req.query.branchId) req.headers['x-branch-id'] = String(req.query.branchId);
    const hasCredentials = Boolean(req.headers.authorization || (route.isStream && req.query.token));
    if (route.isPublic && !hasCredentials) return (route.resource === 'public' ? hubLimiter : limiter)(req, res, next);
    const authenticate = route.isStream ? mw.sseAuth : mw.auth;
    return authenticate(req, res, (err) => (err ? next(err) : mw.branch(req, res, next)));
  });

  router.use(async (req, res, next) => {
    try {
      const route = req.competitionRoute;
      let principal;
      try {
        principal = resolvePrincipal(req);
      } catch (err) {
        return fail(res, err.statusCode || 403, err.message);
      }

      // Luồng SSE công khai giữ một kết nối + RAM cho tới khi người xem đóng tab: giới hạn số luồng mỗi địa chỉ và cả hệ thống.
      if (route.isStream && route.resource === 'public') {
        const release = streamGuard.acquire(req.ip);
        if (!release) return fail(res, 429, 'Đang có quá nhiều luồng trực tiếp được mở từ địa chỉ này — đóng bớt tab rồi thử lại.', 'TOO_MANY_STREAMS');
        res.on('close', release);
      }

      const incoming = new URL(req.originalUrl, 'http://gateway');
      incoming.searchParams.delete('token'); // token của app chính không được lọt sang service
      if (route.isStream) incoming.searchParams.delete('branchId'); // service chặn tham số lạ
      // Sửa searchParams làm URL tự mã hoá lại khoảng trắng thành "+", mà bộ kiểm hợp đồng của service từ chối "+" (400 "must be url encoded")
      // → ô tìm người chơi gõ có khoảng trắng bị lỗi. "+" thật luôn được mã hoá thành %2B nên đổi "+" còn lại sang %20 là an toàn.
      const search = incoming.search.replace(/\+/g, '%20');
      const headers = {
        Authorization: `Bearer ${signServiceToken(config, principal, { stream: route.isStream })}`,
        Accept: route.isStream ? 'text/event-stream' : 'application/json',
        'X-Request-Id': req.requestId || randomUUID()
      };
      if (req.headers['if-match']) headers['If-Match'] = req.headers['if-match'];
      let body;
      if (WRITE_METHODS.has(req.method)) {
        // Frontend nên tự gửi Idempotency-Key để bấm hai lần vẫn một lần; thiếu thì cổng sinh (docs/02 mục 5).
        headers['Idempotency-Key'] = req.headers['idempotency-key'] || randomUUID();
        if (Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding']) {
          headers['Content-Type'] = 'application/json';
          body = JSON.stringify(req.body ?? {});
        }
      }

      const abort = new AbortController();
      res.on('close', () => abort.abort());
      let upstream;
      try {
        upstream = await client.request({
          url: `${config.serviceUrl}/v1${req.path}${search}`,
          method: req.method,
          headers,
          body,
          stream: route.isStream,
          signal: abort.signal
        });
      } catch (err) {
        if (abort.signal.aborted) return undefined;
        return fail(res, err.statusCode || 502, err.message, err.code || 'COMPETITION_UNAVAILABLE');
      }

      // Service từ chối chính token của cổng = lỗi cấu hình (khoá / issuer / audience), không phải lỗi của người dùng.
      // Trả nguyên 401 thì frontend tưởng phiên đăng nhập hết hạn và đăng xuất người dùng.
      if (upstream.status === 401) {
        logger.error('[competition] Service từ chối service token (401) — kiểm tra TRUSTED_ISSUERS / COMPETITION_KEY_ID / audience.');
        return fail(res, 502, 'Dịch vụ thi đấu từ chối xác thực của hệ thống.', 'COMPETITION_AUTH_FAILED');
      }

      res.status(upstream.status);
      for (const name of PASS_HEADERS) {
        const value = upstream.headers.get(name);
        if (value) res.setHeader(name, value);
      }

      if (route.isStream && upstream.status === 200) {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Accel-Buffering', 'no'); // proxy không đệm: tỉ số phải tới màn hình ngay
        res.flushHeaders();
        try {
          for await (const chunk of upstream.body) res.write(chunk);
        } catch {
          /* trình duyệt ngắt hoặc service đóng luồng (token hết hạn) — EventSource tự nối lại */
        }
        return res.end();
      }

      res.setHeader('Cache-Control', 'no-store');
      let payload = Buffer.from(await upstream.arrayBuffer());
      // Lệ phí thi đấu (kế hoạch 59): đăng ký giải / buổi CÓ PHÍ trả về giữ chỗ → lập hoá đơn + URL VNPay trước khi trả cho khách.
      const feeAction = feeService && req.user && req.user.customer ? matchFeeAction(req.method, req.path) : null;
      if (feeAction && upstream.status >= 200 && upstream.status < 300) {
        try {
          payload = await applyFee({ feeService, feeAction, req, payload });
        } catch (err) {
          return fail(res, err.statusCode || 502, err.message, err.code || 'COMPETITION_FEE_FAILED');
        }
        res.removeHeader('Content-Length');
      }
      return res.end(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
};

module.exports = { createGatewayRouter };

// Kế hoạch 77: cổng trợ lý ảo thật (config + client + gateway) trước một assistant-service GIẢ bằng http thật.
// Middleware xác thực / chi nhánh thay bằng bản giả đọc header (đã có test riêng); phần cần MySQL thật nằm ở tests-security.
const http = require('http');
const express = require('express');
const request = require('supertest');
const requestContextMiddleware = require('../src/middleware/requestContextMiddleware');
const { createAssistantGatewayRouter } = require('../src/integrations/assistant/gateway');
const { createAssistantClient } = require('../src/integrations/assistant/client');
const { loadAssistantConfig } = require('../src/integrations/assistant/config');

const SECRET = 'k'.repeat(40);
const silent = { warn: jest.fn(), error: jest.fn(), info: jest.fn() };

const fakeMiddlewares = {
  auth: (req, res, next) => {
    const raw = req.headers['x-test-user'];
    if (!raw) return res.status(401).json({ success: false, data: null, message: 'Không tìm thấy Access Token xác thực.', errors: null });
    req.user = JSON.parse(raw);
    return next();
  },
  branch: (req, res, next) => {
    // Khách không có dòng employee → không có chi nhánh (như middleware thật khi khách không gửi header).
    req.branchId = req.user.role.name === 'admin' ? Number(req.headers['x-branch-id']) || null : (req.user.employee && req.user.employee.branchId) || null;
    next();
  }
};
const EMPLOYEE = { id: 2, role: { name: 'employee' }, employee: { branchId: 1 } };
const ADMIN = { id: 1, role: { name: 'admin' }, employee: { branchId: 1 } };
const CUSTOMER = { id: 3, role: { name: 'customer' } };

let service;
let serviceUrl;
let mode = 'ok';
const seen = [];

beforeAll(async () => {
  service = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      seen.push({ url: req.url, headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString() || '{}') });
      const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      if (mode === 'slow') return setTimeout(() => send(200, { success: true, data: { reply: 'muộn' } }), 500);
      if (mode === 'unauthorized') return send(401, { success: false, message: 'sai secret', code: 'ASSISTANT_UNAUTHORIZED' });
      if (mode === 'quota') return send(429, { success: false, data: null, message: 'Trợ lý đang hết lượt', errors: null, code: 'ASSISTANT_QUOTA' });
      if (mode === 'down503') return send(503, { success: false, data: null, message: 'bận', errors: null, code: 'ASSISTANT_PROVIDER' });
      if (mode === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>'); }
      return send(200, { success: true, data: { reply: 'Hôm nay có 2 lịch.', sources: [{ path: '/bookings', label: 'Đặt Sân' }], toolsUsed: ['lich_dat'] }, message: 'OK', errors: null });
    });
  });
  await new Promise((r) => service.listen(0, '127.0.0.1', r));
  serviceUrl = `http://127.0.0.1:${service.address().port}`;
});
afterAll(() => new Promise((r) => service.close(r)));
beforeEach(() => { mode = 'ok'; seen.length = 0; });

const build = ({ config = { enabled: true, serviceUrl, sharedSecret: SECRET }, client, userLimiter = (req, res, next) => next() } = {}) => {
  const app = express();
  app.use(express.json());
  app.use(requestContextMiddleware);
  app.get('/api/v1/ping', (req, res) => res.json({ ok: true }));
  app.use('/api/v1/assistant', createAssistantGatewayRouter({ config, client: client || createAssistantClient({ logger: silent }), middlewares: fakeMiddlewares, userLimiter, logger: silent }));
  return app;
};
const post = (app, who, body = { message: 'Hôm nay có bao nhiêu lịch?' }, extra = {}) =>
  request(app).post('/api/v1/assistant/chat').set('Authorization', 'Bearer user.token.x').set('x-test-user', JSON.stringify(who)).set(extra).send(body);

describe('cấu hình (Q1: sai thì tắt trợ lý, app chính vẫn chạy)', () => {
  test('không đặt gì → tắt, không cảnh báo', () => {
    const logger = { warn: jest.fn() };
    expect(loadAssistantConfig({}, logger)).toEqual({ enabled: false });
    expect(logger.warn).not.toHaveBeenCalled();
  });
  test.each([
    [{ ASSISTANT_SERVICE_URL: 'http://127.0.0.1:5110' }, /thiếu ASSISTANT_SHARED_SECRET/],
    [{ ASSISTANT_SHARED_SECRET: SECRET }, /thiếu ASSISTANT_SERVICE_URL/],
    [{ ASSISTANT_SERVICE_URL: 'http://127.0.0.1:5110', ASSISTANT_SHARED_SECRET: 'ngan' }, /ngắn hơn 32/],
    [{ ASSISTANT_SERVICE_URL: 'ftp://x', ASSISTANT_SHARED_SECRET: SECRET }, /http\(s\)/]
  ])('đặt dở dang / sai → tắt + cảnh báo, KHÔNG ném (%#)', (env, re) => {
    const logger = { warn: jest.fn() };
    const c = loadAssistantConfig(env, logger);
    expect(c.enabled).toBe(false);
    expect(c.problems.join(' ')).toMatch(re);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
  test('đủ và hợp lệ → bật', () => {
    expect(loadAssistantConfig({ ASSISTANT_SERVICE_URL: 'http://127.0.0.1:5110/', ASSISTANT_SHARED_SECRET: SECRET })).toEqual({ enabled: true, serviceUrl: 'http://127.0.0.1:5110', sharedSecret: SECRET });
  });
});

test('tắt → /chat 503 ASSISTANT_DISABLED, /status báo tắt, không gọi service', async () => {
  const app = build({ config: { enabled: false } });
  const r = await post(app, EMPLOYEE);
  expect(r.status).toBe(503);
  expect(r.body.code).toBe('ASSISTANT_DISABLED');
  expect((await request(app).get('/api/v1/assistant/status')).body.data).toEqual({ enabled: false, available: false });
  expect(seen).toHaveLength(0);
});

test('chưa đăng nhập → 401 của app; vai trò lạ → 403; không gọi service', async () => {
  const app = build();
  expect((await request(app).post('/api/v1/assistant/chat').send({ message: 'a' })).status).toBe(401);
  const r = await post(app, { id: 9, role: { name: 'guest' } });
  expect(r.status).toBe(403);
  expect(r.body.code).toBe('ASSISTANT_FORBIDDEN');
  expect(seen).toHaveLength(0);
});

test('đợt 2: khách được chuyển sang service, không kèm X-Branch-Id', async () => {
  const r = await post(build(), CUSTOMER);
  expect(r.status).toBe(200);
  expect(seen[0].headers['x-user-role']).toBe('customer');
  expect(seen[0].headers['x-user-id']).toBe('3');
  expect(seen[0].headers['x-branch-id']).toBeUndefined();
});

test('chuyển tiếp: token của người dùng, secret, id/vai trò, chi nhánh ĐÃ XÁC THỰC; body chỉ message + history', async () => {
  const app = build();
  const r = await post(app, EMPLOYEE, { message: 'a', history: [{ role: 'user', text: 'b' }], role: 'admin', extra: 1 }, { 'x-branch-id': '3' });
  expect(r.status).toBe(200);
  expect(r.body.data.reply).toBe('Hôm nay có 2 lịch.');
  const h = seen[0].headers;
  expect(seen[0].url).toBe('/v1/chat');
  expect(h.authorization).toBe('Bearer user.token.x');
  expect(h['x-assistant-secret']).toBe(SECRET);
  expect(h['x-user-id']).toBe('2');
  expect(h['x-user-role']).toBe('employee');
  // Nhân viên gửi X-Branch-Id=3 nhưng chi nhánh đã xác thực là 1 (middleware thật trả 403 — ở đây kiểm cổng dùng req.branchId).
  expect(h['x-branch-id']).toBe('1');
  expect(h['x-request-id']).toBeTruthy();
  expect(seen[0].body).toEqual({ message: 'a', history: [{ role: 'user', text: 'b' }] });
});

test('admin chưa chọn chi nhánh → không gửi X-Branch-Id', async () => {
  await post(build(), ADMIN);
  expect(seen[0].headers['x-branch-id']).toBeUndefined();
});

test('service trả 429 (hết lượt) → chuyển nguyên mã cho giao diện', async () => {
  mode = 'quota';
  const r = await post(build(), EMPLOYEE);
  expect(r.status).toBe(429);
  expect(r.body.code).toBe('ASSISTANT_QUOTA');
});

test('service trả 401 → 502 ASSISTANT_AUTH_FAILED (không để trình duyệt tưởng hết phiên)', async () => {
  mode = 'unauthorized';
  const r = await post(build(), EMPLOYEE);
  expect(r.status).toBe(502);
  expect(r.body.code).toBe('ASSISTANT_AUTH_FAILED');
});

test('service trả rác → 502', async () => {
  mode = 'html';
  expect((await post(build(), EMPLOYEE)).status).toBe(502);
});

test('service chậm → 504; service chết → 503; các route khác vẫn chạy', async () => {
  mode = 'slow';
  const slowApp = build({ client: createAssistantClient({ timeoutMs: 100, logger: silent }) });
  const r1 = await post(slowApp, EMPLOYEE);
  expect(r1.status).toBe(504);
  expect(r1.body.code).toBe('ASSISTANT_UNAVAILABLE');

  const deadApp = build({ config: { enabled: true, serviceUrl: 'http://127.0.0.1:1', sharedSecret: SECRET } });
  const r2 = await post(deadApp, EMPLOYEE);
  expect(r2.status).toBe(503);
  expect((await request(deadApp).get('/api/v1/ping')).status).toBe(200);
});

test('5 lỗi liên tiếp → ngắt mạch 30 giây: không gọi service nữa, /status báo không sẵn sàng', async () => {
  mode = 'down503';
  let t = 1000;
  const client = createAssistantClient({ now: () => t, logger: silent });
  const app = build({ client });
  for (let i = 0; i < 5; i += 1) expect((await post(app, EMPLOYEE)).status).toBe(503);
  expect(seen).toHaveLength(5);
  const blocked = await post(app, EMPLOYEE);
  expect(blocked.status).toBe(503);
  expect(blocked.body.message).toMatch(/tạm ngưng/);
  expect(seen).toHaveLength(5);
  expect((await request(app).get('/api/v1/assistant/status')).body.data).toEqual({ enabled: true, available: false });
  mode = 'ok';
  t += 30001;
  expect((await post(app, EMPLOYEE)).status).toBe(200);
});

test('giới hạn theo tài khoản: 20 tin / 10 phút, người khác không bị ảnh hưởng', async () => {
  const app = build({ userLimiter: null });
  for (let i = 0; i < 20; i += 1) expect((await post(app, EMPLOYEE)).status).toBe(200);
  const r = await post(app, EMPLOYEE);
  expect(r.status).toBe(429);
  expect(r.body.code).toBe('ASSISTANT_RATE_LIMITED');
  expect((await post(app, { ...EMPLOYEE, id: 99 })).status).toBe(200);
});

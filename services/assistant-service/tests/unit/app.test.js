// HTTP của service: chạy thật trên cổng ngẫu nhiên, adapter giả, bộ đếm trong bộ nhớ, app chính giả.
const { createApp } = require('../../src/app');
const { createFakeProvider } = require('../../src/providers/fake');
const { createMemoryUsageStore } = require('../../src/usage/usageStore');
const { ProviderQuotaError, ProviderError } = require('../../src/providers');
const F = require('../fixtures/appResponses');

const SECRET = 's'.repeat(40);
const config = {
  version: 't',
  sharedSecret: SECRET,
  timezone: 'Asia/Ho_Chi_Minh',
  limits: { dailyModelCalls: 100, userMessagesPerDay: 3, maxToolSteps: 5, maxMessageChars: 1000, maxHistoryTurns: 10, maxHistoryChars: 24000 }
};
const logs = [];
const logger = { info: (o) => logs.push(o), warn: (o) => logs.push(o), error: (o) => logs.push(o) };

let server;
let base;
let script;
let usage;
const appCalls = [];
const appClient = {
  async get(ctx, path, query, opts) {
    appCalls.push({ ctx, path, branchId: opts && opts.branchId });
    if (path === '/bookings') return { data: F.bookings };
    throw new Error('?');
  }
};

beforeAll(async () => {
  const provider = createFakeProvider({ script: (input, n) => script(input, n) });
  usage = createMemoryUsageStore();
  const app = createApp({ config, provider, usage, appClient, logger });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((r) => server.close(r)));
beforeEach(() => {
  logs.length = 0;
  appCalls.length = 0;
  // Theo tin cuối (không theo số lần gọi) để thứ tự các test không ảnh hưởng nhau.
  script = ({ messages }) => (messages[messages.length - 1].role === 'user' ? { toolCalls: [{ id: 'a', name: 'lich_dat', args: {} }] } : { text: 'Hôm nay có **2** lịch.' });
});

const headers = (over = {}) => ({
  'content-type': 'application/json',
  'x-assistant-secret': SECRET,
  authorization: 'Bearer abc.def.ghi',
  'x-user-id': '7',
  'x-user-role': 'employee',
  ...over
});
const chat = (body, h) => fetch(`${base}/v1/chat`, { method: 'POST', headers: headers(h), body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));

test('thiếu / sai secret → 401, không chạy gì', async () => {
  const r = await chat({ message: 'x' }, { 'x-assistant-secret': 'sai' });
  expect(r.status).toBe(401);
  expect(r.body.code).toBe('ASSISTANT_UNAUTHORIZED');
});

test('khách (đợt 2) được hỏi nhưng không được kèm X-Branch-Id; vai trò lạ → 403', async () => {
  script = () => ({ text: 'Chào bạn' });
  const ok = await chat({ message: 'x' }, { 'x-user-role': 'customer', 'x-user-id': '30' });
  expect(ok.status).toBe(200);
  const withBranch = await chat({ message: 'x' }, { 'x-user-role': 'customer', 'x-user-id': '30', 'x-branch-id': '1' });
  expect(withBranch.status).toBe(400);
  const r = await chat({ message: 'x' }, { 'x-user-role': 'guest', 'x-user-id': '31' });
  expect(r.status).toBe(403);
});

test.each([
  [{ message: '' }],
  [{ message: 'x'.repeat(1001) }],
  [{ message: 'a', history: 'x' }],
  [{ message: 'a', history: [{ role: 'system', text: 'x' }] }]
])('body sai → 400 (%#)', async (body) => {
  const r = await chat(body, { 'x-user-id': '8' });
  expect(r.status).toBe(400);
  expect(r.body.code).toBe('ASSISTANT_BAD_REQUEST');
});

test('thiếu token người dùng / X-Branch-Id rác → 400', async () => {
  expect((await chat({ message: 'a' }, { authorization: 'Basic x' })).status).toBe(400);
  expect((await chat({ message: 'a' }, { 'x-branch-id': 'abc' })).status).toBe(400);
});

test('trả lời + nguồn; gọi app chính bằng đúng token và chi nhánh; log không có nội dung', async () => {
  const r = await chat({ message: 'Hôm nay có bao nhiêu lịch?', history: [] }, { 'x-user-id': '9', 'x-branch-id': '2', 'x-request-id': 'req-1' });
  expect(r.status).toBe(200);
  expect(r.body.data).toEqual({ reply: 'Hôm nay có **2** lịch.', sources: [{ path: '/bookings', label: 'Đặt Sân' }], toolsUsed: ['lich_dat'] });
  expect(appCalls[0].ctx).toMatchObject({ authorization: 'Bearer abc.def.ghi', branchId: 2, requestId: 'req-1' });
  const line = logs.find((l) => l.outcome === 'ok');
  expect(line).toMatchObject({ requestId: 'req-1', userId: 9, role: 'employee', modelCalls: 2, tools: ['lich_dat'] });
  expect(JSON.stringify(logs)).not.toMatch(/bao nhiêu lịch|2\*\* lịch|abc\.def/);
});

test('mỗi người tối đa N tin / ngày → 429 ASSISTANT_USER_LIMIT', async () => {
  for (let i = 0; i < 3; i += 1) expect((await chat({ message: 'a' }, { 'x-user-id': '10' })).status).toBe(200);
  const r = await chat({ message: 'a' }, { 'x-user-id': '10' });
  expect(r.status).toBe(429);
  expect(r.body.code).toBe('ASSISTANT_USER_LIMIT');
});

test('nhà cung cấp hết lượt → 429 ASSISTANT_QUOTA; lỗi khác → 503', async () => {
  script = () => new ProviderQuotaError('x');
  expect((await chat({ message: 'a' }, { 'x-user-id': '11' })).body.code).toBe('ASSISTANT_QUOTA');
  script = () => new ProviderError('x', { status: 500 });
  const r = await chat({ message: 'a' }, { 'x-user-id': '11' });
  expect(r.status).toBe(503);
  expect(r.body.code).toBe('ASSISTANT_PROVIDER');
});

test('health trả ok', async () => {
  const r = await fetch(`${base}/health`).then((x) => x.json());
  expect(r).toMatchObject({ status: 'ok', provider: 'fake' });
});

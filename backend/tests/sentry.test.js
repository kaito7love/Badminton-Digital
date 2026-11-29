const http = require('http');

// Máy chủ "Sentry giả": nhận envelope như ingest thật, để kiểm đường đi đầy đủ SDK → lọc → mạng mà không cần tài khoản Sentry.
const startFakeIngest = () => new Promise((resolve) => {
  const received = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ url: req.url, method: req.method, body: Buffer.concat(chunks).toString('utf8') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"id":"ok"}');
    });
  });
  server.listen(0, '127.0.0.1', () => resolve({ server, received, port: server.address().port }));
});

describe('sentry: tắt mặc định', () => {
  test('không có SENTRY_DSN → không bật, mọi hàm là no-op, không nạp SDK', async () => {
    jest.resetModules();
    const sdk = jest.fn();
    jest.doMock('@sentry/node', () => { sdk(); return {}; });
    const sentry = require('../src/utils/sentry');
    expect(sentry.initSentry({})).toBe(false);
    expect(sentry.initSentry({ SENTRY_DSN: '   ' })).toBe(false);
    expect(sentry.isEnabled()).toBe(false);
    expect(() => sentry.captureServerError(new Error('x'), { requestId: 'r' })).not.toThrow();
    await expect(sentry.flushSentry(10)).resolves.toBe(true);
    expect(sdk).not.toHaveBeenCalled();
    jest.dontMock('@sentry/node');
  });

  test('SDK hỏng khi khởi tạo → không làm sập ứng dụng, trả false', () => {
    jest.resetModules();
    jest.doMock('@sentry/node', () => { throw new Error('hỏng'); });
    const sentry = require('../src/utils/sentry');
    expect(sentry.initSentry({ SENTRY_DSN: 'http://k@127.0.0.1:1/1' })).toBe(false);
    expect(sentry.isEnabled()).toBe(false);
    jest.dontMock('@sentry/node');
  });
});

describe('sentry: đường đi thật tới một ingest giả', () => {
  let ingest;
  let sentry;
  beforeAll(async () => {
    jest.resetModules();
    jest.unmock('@sentry/node');
    ingest = await startFakeIngest();
    sentry = require('../src/utils/sentry');
    sentry.initSentry({ SENTRY_DSN: `http://publickey@127.0.0.1:${ingest.port}/42`, SENTRY_ENVIRONMENT: 'test-env', GIT_COMMIT: 'abc1234def' });
  });
  afterAll(() => new Promise((resolve) => ingest.server.close(resolve)));

  test('lỗi máy chủ tới ingest kèm tag requestId/route, đã che email + SĐT + token, không có body/query/IP', async () => {
    expect(sentry.isEnabled()).toBe(true);
    const err = new Error('Không gửi được cho nam.nguyen@gmail.com số 0903333333 Bearer abcdef1234567890xyz');
    sentry.captureServerError(err, { requestId: 'req-777', method: 'POST', path: '/api/v1/auth/login', userId: 7, branchId: 2, kind: 'http' });
    await sentry.flushSentry(5000);

    const envelopes = ingest.received.filter((r) => r.url.startsWith('/api/42/envelope'));
    expect(envelopes.length).toBeGreaterThanOrEqual(1);
    const text = envelopes.map((r) => r.body).join('\n');
    expect(text).toContain('Không gửi được cho [email] số [sdt] Bearer [token]');
    expect(text).toContain('req-777');
    expect(text).toContain('POST /api/v1/auth/login');
    expect(text).toContain('test-env');
    expect(text).toContain('abc1234def');
    for (const leak of ['nam.nguyen@gmail.com', '0903333333', 'abcdef1234567890xyz']) expect(text).not.toContain(leak);
    // người dùng chỉ là id số
    expect(text).toContain('"id":"7"');
    expect(text).not.toMatch(/ip_address/);
  });
});

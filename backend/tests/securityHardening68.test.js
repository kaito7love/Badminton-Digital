// Kế hoạch 68 — siết bảo mật: limiter theo tài khoản (S1), limiter đổi mật khẩu (S2), ghim HS256 (S3), lỗi JSON chung (S5).
process.env.JWT_ACCESS_SECRET = 'hardening-68-access-secret-0123456789abcdef0123';
process.env.JWT_REFRESH_SECRET = 'hardening-68-refresh-secret-0123456789abcdef012';

jest.mock('../src/utils/sentry', () => ({ captureServerError: jest.fn() }));
jest.mock('../src/services/AuditService', () => ({ recordSafe: jest.fn(async () => null) }));
// Controller giả: route thật (limiter + validator thật), không cần DB. Mật khẩu "dung" là đúng.
jest.mock('../src/controllers/authController', () => {
  const ok = (req, res) => res.json({ success: true, data: null, message: 'ok', errors: null });
  const err = (status, message) => Object.assign(new Error(message), { statusCode: status });
  return {
    register: ok,
    login: (req, res, next) => (req.body.password === 'dung' ? ok(req, res) : next(err(401, 'Sai thông tin.'))),
    refreshToken: ok,
    forgotPassword: ok,
    resetPassword: ok,
    getProfile: ok,
    logout: ok,
    listSessions: ok,
    revokeOtherSessions: ok,
    revokeSession: ok,
    changePassword: (req, res, next) => (req.body.oldPassword === 'dung' ? ok(req, res) : next(err(400, 'Mật khẩu cũ sai.')))
  };
});
jest.mock('../src/middleware/authMiddleware', () => (req, res, next) => {
  req.user = { id: Number(req.get('x-test-user')) || 1 };
  next();
});

const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const logger = require('../src/utils/logger');
const AuditService = require('../src/services/AuditService');
const errorHandler = require('../src/middleware/errorHandler');
const { loginAccountKey, ACCOUNT_THROTTLED_MESSAGE } = require('../src/utils/loginThrottle');
const {
  generateAccessToken, generateRefreshToken, generateResetToken,
  verifyAccessToken, verifyRefreshToken, verifyResetToken
} = require('../src/utils/jwt');

const makeApp = () => {
  // Router mới cho mỗi app → bộ đếm limiter mới (limiter tạo lúc require route).
  let router;
  jest.isolateModules(() => { router = require('../src/routes/authRoutes'); });
  const app = express();
  app.set('trust proxy', 1); // để mỗi yêu cầu mang một IP riêng qua X-Forwarded-For
  app.use(express.json({ limit: '1kb' }));
  app.use('/api/v1/auth', router);
  app.use(errorHandler);
  return app;
};

let ipSeq = 0;
const nextIp = () => { ipSeq += 1; return `10.68.${Math.floor(ipSeq / 250)}.${(ipSeq % 250) + 1}`; };

beforeEach(() => {
  jest.spyOn(logger, 'warn').mockImplementation(() => {});
  jest.spyOn(logger, 'error').mockImplementation(() => {});
  AuditService.recordSafe.mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('S1 — loginAccountKey chuẩn hoá giống AuthService.login', () => {
  test('các cách gõ cùng một số điện thoại ra cùng một khoá', () => {
    const keys = ['0903333333', '0903 333 333', '+84903333333', '0903-333-333', ' 0903333333 ']
      .map((identifier) => loginAccountKey({ identifier }));
    expect(new Set(keys)).toEqual(new Set(['phone:0903333333']));
  });

  test('email không phân biệt hoa thường, nhận cả trường `email` cũ', () => {
    expect(loginAccountKey({ identifier: 'Admin@Badminton.COM' })).toBe('email:admin@badminton.com');
    expect(loginAccountKey({ email: 'admin@badminton.com' })).toBe('email:admin@badminton.com');
  });

  test('không có định danh → null (limiter bỏ qua, validator trả 400)', () => {
    expect(loginAccountKey({})).toBeNull();
    expect(loginAccountKey({ identifier: '   ' })).toBeNull();
    expect(loginAccountKey(undefined)).toBeNull();
  });

  test('khoá bị cắt độ dài, không phình bộ nhớ', () => {
    expect(loginAccountKey({ identifier: `${'a'.repeat(5000)}@x.com` }).length).toBeLessThan(300);
  });
});

describe('S1 — dò một tài khoản từ nhiều IP', () => {
  test('20 lần sai từ 20 IP → lần thứ 21 bị 429 kể cả mật khẩu đúng; tài khoản khác vẫn đăng nhập được', async () => {
    const app = makeApp();
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
        .send({ identifier: i % 2 ? '0903 333 333' : '+84903333333', password: 'sai' });
      expect(res.status).toBe(401);
    }
    const blocked = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
      .send({ identifier: '0903333333', password: 'dung' });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ success: false, data: null, message: ACCOUNT_THROTTLED_MESSAGE, errors: null });

    const other = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
      .send({ identifier: '0904444444', password: 'dung' });
    expect(other.status).toBe(200);
  });

  test('đăng nhập đúng không làm tăng bộ đếm', async () => {
    const app = makeApp();
    for (let i = 0; i < 25; i += 1) {
      const res = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
        .send({ identifier: 'nv@x.com', password: 'dung' });
      expect(res.status).toBe(200);
    }
    for (let i = 0; i < 19; i += 1) {
      await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp()).send({ identifier: 'nv@x.com', password: 'sai' });
    }
    const stillOk = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
      .send({ identifier: 'NV@x.com', password: 'dung' });
    expect(stillOk.status).toBe(200);
  });

  test('bị chặn thì ghi đúng MỘT dòng audit auth.account_throttled, định danh đã che', async () => {
    const app = makeApp();
    const id = `09${crypto.randomInt(10000000, 99999999)}`;
    for (let i = 0; i < 23; i += 1) {
      await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp()).send({ identifier: id, password: 'sai' });
    }
    const rows = AuditService.recordSafe.mock.calls.map(([row]) => row).filter((row) => row.action === 'auth.account_throttled');
    expect(rows).toHaveLength(1);
    expect(rows[0].newValues.identifier).toBe(`${id.slice(0, 3)}***${id.slice(-3)}`);
    expect(JSON.stringify(rows[0])).not.toContain(id);
  });

  test('limiter theo IP cũ vẫn còn: 11 lần từ một IP vào 11 tài khoản khác nhau → 429', async () => {
    const app = makeApp();
    const ip = nextIp();
    const statuses = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip)
        .send({ identifier: `u${i}@x.com`, password: 'sai' })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('S2 — giới hạn đổi mật khẩu theo người dùng', () => {
  test('lần thứ 11 trong 15 phút → 429; người dùng khác cùng IP không bị ảnh hưởng', async () => {
    const app = makeApp();
    const body = { oldPassword: 'sai', newPassword: 'Mat-Khau-Moi-2026' };
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).put('/api/v1/auth/change-password').set('x-test-user', '7').send(body);
      expect(res.status).toBe(400);
    }
    const blocked = await request(app).put('/api/v1/auth/change-password').set('x-test-user', '7').send({ ...body, oldPassword: 'dung' });
    expect(blocked.status).toBe(429);
    const other = await request(app).put('/api/v1/auth/change-password').set('x-test-user', '8').send({ ...body, oldPassword: 'dung' });
    expect(other.status).toBe(200);
  });
});

describe('S3 — JWT chỉ nhận HS256', () => {
  const user = { id: 9, email: 'a@x.com', role: { name: 'admin' }, tokenVersion: 0, passwordHash: '$2b$10$abcdefghijklmnopqrstuv' };

  test('token của chính app (HS256) vẫn qua', () => {
    expect(verifyAccessToken(generateAccessToken(user, 's1')).id).toBe(9);
    expect(verifyRefreshToken(generateRefreshToken(user, 's1')).id).toBe(9);
    expect(verifyResetToken(generateResetToken(user), user).id).toBe(9);
  });

  test.each(['HS384', 'HS512'])('ký %s bằng ĐÚNG secret vẫn bị từ chối', (algorithm) => {
    const access = jwt.sign({ id: 9, role: 'admin' }, process.env.JWT_ACCESS_SECRET, { algorithm });
    const refresh = jwt.sign({ id: 9 }, process.env.JWT_REFRESH_SECRET, { algorithm });
    const reset = jwt.sign({ id: 9, type: 'password_reset' }, `${process.env.JWT_ACCESS_SECRET}.${user.passwordHash}`, { algorithm });
    expect(() => verifyAccessToken(access)).toThrow(/invalid algorithm/);
    expect(() => verifyRefreshToken(refresh)).toThrow(/invalid algorithm/);
    expect(() => verifyResetToken(reset, user)).toThrow(/invalid algorithm/);
  });
});

describe('S5 — body hỏng/quá lớn trả câu chung', () => {
  test('JSON hỏng → 400, không lộ câu báo của trình phân tích', async () => {
    const res = await request(makeApp()).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, data: null, message: 'Dữ liệu gửi lên không đúng định dạng JSON.', errors: null });
    expect(JSON.stringify(res.body)).not.toMatch(/position|Unexpected|Expected/);
  });

  test('body quá lớn → 413, câu chung', async () => {
    const res = await request(makeApp()).post('/api/v1/auth/login').send({ identifier: 'a@x.com', password: 'x'.repeat(5000) });
    expect(res.status).toBe(413);
    expect(res.body.message).toBe('Dữ liệu gửi lên quá lớn.');
  });
});

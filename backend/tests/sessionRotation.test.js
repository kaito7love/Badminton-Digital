// R3 + R4 (báo cáo 33; kế hoạch 37 nhóm C): xoay vòng refresh token có ân hạn và thu hồi access token.
// Không cần DB: User.scope(...).findByPk / User.update được thay bằng bản giả.
const crypto = require('crypto');
const express = require('express');
const request = require('supertest');

process.env.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('hex');
process.env.JWT_REFRESH_SECRET = crypto.randomBytes(48).toString('hex');

const jwt = require('jsonwebtoken');
const { User, UserSession, sequelize } = require('../src/models');
const AuthService = require('../src/services/AuthService');
const authMiddleware = require('../src/middleware/authMiddleware');
const {
  generateAccessToken, generateRefreshToken, verifyAccessToken, hashRefreshToken
} = require('../src/utils/jwt');

const base = (overrides = {}) => ({
  id: 7, email: 'a@example.test', isActive: true, tokenVersion: 0,
  role: { name: 'customer' }, refreshToken: null, previousRefreshToken: null, previousRefreshExpiresAt: null,
  ...overrides
});

describe('jwt — claim mới', () => {
  test('refresh token có jti: hai token ký trong CÙNG giây khác nhau', () => {
    const a = generateRefreshToken({ id: 1 });
    const b = generateRefreshToken({ id: 1 });
    expect(a).not.toBe(b);
    expect(jwt.decode(a).jti).toBeTruthy();
    expect(jwt.decode(a).jti).not.toBe(jwt.decode(b).jti);
  });

  test('access token mang tv = tokenVersion của user (mặc định 0)', () => {
    expect(verifyAccessToken(generateAccessToken(base({ tokenVersion: 3 }))).tv).toBe(3);
    expect(verifyAccessToken(generateAccessToken({ id: 1, email: 'x' })).tv).toBe(0);
  });
});

describe('AuthService.refreshAccessToken — xoay vòng và ân hạn trên từng phiên (B2)', () => {
  let sessionUpdate;
  const SID = 'sid-device-a';

  // Dựng user + phiên giả; `sessions` là chuỗi trả lần lượt cho các lần UserSession.findOne.
  const stub = (user, ...sessions) => {
    jest.spyOn(User, 'findByPk').mockResolvedValue(user);
    const findOne = jest.spyOn(UserSession, 'findOne');
    sessions.forEach((s) => findOne.mockResolvedValueOnce(s));
    return findOne;
  };
  const session = (overrides = {}) => ({
    id: 11, sid: SID, userId: 7, refreshToken: null, previousRefreshToken: null, previousRefreshExpiresAt: null, ...overrides
  });
  const tokenOf = () => generateRefreshToken({ id: 7 }, SID);

  beforeEach(() => { sessionUpdate = jest.spyOn(UserSession, 'update').mockResolvedValue([1]); });
  afterEach(() => jest.restoreAllMocks());

  test('token hiện tại → cấp cặp MỚI cùng sid, ghi hash mới + chuyển hash cũ sang previous ~30 giây (so-và-đổi)', async () => {
    const t0 = tokenOf();
    stub(base(), session({ refreshToken: hashRefreshToken(t0) }));

    const before = Date.now();
    const result = await AuthService.refreshAccessToken(t0);

    expect(typeof result.accessToken).toBe('string');
    expect(result.refreshToken).not.toBe(t0);
    expect(jwt.decode(result.refreshToken).sid).toBe(SID);
    expect(verifyAccessToken(result.accessToken).sid).toBe(SID);

    const [values, options] = sessionUpdate.mock.calls[0];
    expect(values.refreshToken).toBe(hashRefreshToken(result.refreshToken));
    expect(values.previousRefreshToken).toBe(hashRefreshToken(t0));
    const graceMs = new Date(values.previousRefreshExpiresAt).getTime() - before;
    expect(graceMs).toBeGreaterThan(25 * 1000);
    expect(graceMs).toBeLessThanOrEqual(31 * 1000);
    // compare-and-swap trên đúng dòng phiên: chỉ ghi khi hash trong DB vẫn là hash vừa đọc
    expect(options.where).toEqual({ id: 11, refreshToken: hashRefreshToken(t0) });
  });

  test('token cũ trong ân hạn → CHỈ access token, không xoay, không trả refresh token', async () => {
    const tOld = tokenOf();
    stub(base(), session({
      refreshToken: hashRefreshToken(tokenOf()),
      previousRefreshToken: hashRefreshToken(tOld),
      previousRefreshExpiresAt: new Date(Date.now() + 10 * 1000)
    }));

    const result = await AuthService.refreshAccessToken(tOld);

    expect(typeof result.accessToken).toBe('string');
    expect(result.refreshToken).toBeUndefined();
    expect(sessionUpdate).not.toHaveBeenCalled();
  });

  test('token cũ QUÁ ân hạn → 401', async () => {
    const tOld = tokenOf();
    stub(base(), session({
      refreshToken: hashRefreshToken(tokenOf()),
      previousRefreshToken: hashRefreshToken(tOld),
      previousRefreshExpiresAt: new Date(Date.now() - 1000)
    }));
    await expect(AuthService.refreshAccessToken(tOld)).rejects.toMatchObject({ statusCode: 401 });
    expect(sessionUpdate).not.toHaveBeenCalled();
  });

  test('token lạ (không phải hiện tại cũng không phải previous) → 401', async () => {
    stub(base(), session({
      refreshToken: hashRefreshToken(tokenOf()),
      previousRefreshToken: hashRefreshToken(tokenOf()),
      previousRefreshExpiresAt: new Date(Date.now() + 10 * 1000)
    }));
    await expect(AuthService.refreshAccessToken(tokenOf())).rejects.toMatchObject({ statusCode: 401 });
  });

  test('thua cuộc đua so-và-đổi (update ảnh hưởng 0 dòng) → rơi về ân hạn thay vì 500/401', async () => {
    const t0 = tokenOf();
    const winnerToken = tokenOf();
    // đọc 1: token ta đưa còn là hiện tại; đọc 2 (sau khi thua): đã bị đối thủ xoay → t0 thành previous
    stub(base(),
      session({ refreshToken: hashRefreshToken(t0) }),
      session({ refreshToken: hashRefreshToken(winnerToken), previousRefreshToken: hashRefreshToken(t0), previousRefreshExpiresAt: new Date(Date.now() + 20 * 1000) }));
    sessionUpdate.mockResolvedValueOnce([0]);

    const result = await AuthService.refreshAccessToken(t0);

    expect(typeof result.accessToken).toBe('string');
    expect(result.refreshToken).toBeUndefined();
  });

  test('tài khoản bị khoá → 401 ngay cả khi token đúng', async () => {
    const t0 = tokenOf();
    stub(base({ isActive: false }), session({ refreshToken: hashRefreshToken(t0) }));
    await expect(AuthService.refreshAccessToken(t0)).rejects.toMatchObject({ statusCode: 401 });
  });

  test('phiên đã bị xoá (đăng xuất thiết bị đó) → 401', async () => {
    stub(base(), null);
    await expect(AuthService.refreshAccessToken(tokenOf())).rejects.toMatchObject({ statusCode: 401 });
  });

  test('refresh token của bản cũ (không có sid) không còn được nhận → 401, không đụng DB', async () => {
    const findUser = jest.spyOn(User, 'findByPk');
    await expect(AuthService.refreshAccessToken(generateRefreshToken({ id: 7 }))).rejects.toMatchObject({ statusCode: 401 });
    expect(findUser).not.toHaveBeenCalled();
  });

  test('access token cấp ra mang tokenVersion hiện tại của user', async () => {
    const t0 = tokenOf();
    stub(base({ tokenVersion: 4 }), session({ refreshToken: hashRefreshToken(t0) }));
    const { accessToken } = await AuthService.refreshAccessToken(t0);
    expect(verifyAccessToken(accessToken).tv).toBe(4);
  });
});

describe('createSession — mỗi thiết bị một phiên', () => {
  afterEach(() => jest.restoreAllMocks());

  test('tạo dòng phiên với hash của refresh token mang đúng sid; cắt user-agent/ip', async () => {
    const create = jest.spyOn(UserSession, 'create').mockResolvedValue({});
    jest.spyOn(UserSession, 'findAll').mockResolvedValue([]);
    const { sid, refreshToken } = await AuthService.createSession({ id: 7 }, { userAgent: 'x'.repeat(400), ip: '1.2.3.4' });
    expect(jwt.decode(refreshToken).sid).toBe(sid);
    const row = create.mock.calls[0][0];
    expect(row.sid).toBe(sid);
    expect(row.userId).toBe(7);
    expect(row.refreshToken).toBe(hashRefreshToken(refreshToken));
    expect(row.userAgent).toHaveLength(255);
    expect(row.ip).toBe('1.2.3.4');
  });

  test('hai lần đăng nhập → hai sid khác nhau (không ghi đè nhau)', async () => {
    jest.spyOn(UserSession, 'create').mockResolvedValue({});
    jest.spyOn(UserSession, 'findAll').mockResolvedValue([]);
    const a = await AuthService.createSession({ id: 7 });
    const b = await AuthService.createSession({ id: 7 });
    expect(a.sid).not.toBe(b.sid);
  });

  test('vượt trần 10 phiên → xoá các phiên dùng lâu nhất', async () => {
    jest.spyOn(UserSession, 'create').mockResolvedValue({});
    const findAll = jest.spyOn(UserSession, 'findAll').mockResolvedValue([{ id: 91 }, { id: 92 }]);
    const destroy = jest.spyOn(UserSession, 'destroy').mockResolvedValue(2);
    await AuthService.createSession({ id: 7 });
    expect(findAll.mock.calls[0][0]).toMatchObject({ where: { userId: 7 }, offset: 10, order: [['lastUsedAt', 'DESC'], ['id', 'DESC']] });
    expect(destroy).toHaveBeenCalledWith({ where: { id: [91, 92] } });
  });

  test('purgeExpiredSessions: xoá phiên không dùng quá 8 ngày', async () => {
    const destroy = jest.spyOn(UserSession, 'destroy').mockResolvedValue(3);
    const now = new Date('2026-11-18T00:00:00Z');
    expect(await AuthService.purgeExpiredSessions(now)).toBe(3);
    const cutoff = destroy.mock.calls[0][0].where.lastUsedAt[require('sequelize').Op.lt];
    expect(new Date(cutoff).toISOString()).toBe('2026-11-10T00:00:00.000Z');
  });
});

describe('logout / đổi mật khẩu thu hồi đúng phạm vi (B2)', () => {
  afterEach(() => jest.restoreAllMocks());

  test('logout: chỉ xoá phiên CỦA THIẾT BỊ NÀY, không tăng token_version, không đụng users', async () => {
    const destroy = jest.spyOn(UserSession, 'destroy').mockResolvedValue(1);
    const userUpdate = jest.spyOn(User, 'update').mockResolvedValue([1]);
    await AuthService.logout(7, 'sid-a');
    expect(destroy).toHaveBeenCalledWith({ where: { userId: 7, sid: 'sid-a' } });
    expect(userUpdate).not.toHaveBeenCalled();
  });

  test('logout bằng access token cũ không có sid → không xoá gì, không lỗi', async () => {
    const destroy = jest.spyOn(UserSession, 'destroy').mockResolvedValue(0);
    await expect(AuthService.logout(7, null)).resolves.toMatchObject({ message: expect.any(String) });
    expect(destroy).not.toHaveBeenCalled();
  });

  test('đổi mật khẩu: token_version + 1, xoá MỌI phiên cũ, mở phiên mới cho thiết bị đang đổi (access token mang version MỚI + sid mới)', async () => {
    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash('Cu@123456xyz', 4);
    jest.spyOn(User, 'scope').mockReturnValue({
      findByPk: jest.fn().mockResolvedValue(base({ tokenVersion: 2, passwordHash: hash, phone: '0911111111' }))
    });
    const userUpdate = jest.spyOn(User, 'update').mockResolvedValue([1]);
    const destroy = jest.spyOn(UserSession, 'destroy').mockResolvedValue(3);
    jest.spyOn(UserSession, 'create').mockResolvedValue({});
    jest.spyOn(UserSession, 'findAll').mockResolvedValue([]);

    const result = await AuthService.changePassword(7, { oldPassword: 'Cu@123456xyz', newPassword: 'Tr0ng-Ngay-M@i-9' });

    expect(userUpdate.mock.calls[0][0].tokenVersion).toBe(3);
    expect(destroy).toHaveBeenCalledWith({ where: { userId: 7 } });
    const claims = verifyAccessToken(result.accessToken);
    expect(claims.tv).toBe(3);
    expect(claims.sid).toBe(jwt.decode(result.refreshToken).sid);
  });
});

describe('authMiddleware — kiểm phiên theo sid (B2)', () => {
  afterEach(() => jest.restoreAllMocks());

  const run = (user, token) => {
    jest.spyOn(User, 'findByPk').mockResolvedValue(user);
    const app = express();
    app.get('/me', authMiddleware, (req, res) => res.json({ ok: true, sid: req.sessionId || null }));
    return request(app).get('/me').set('Authorization', `Bearer ${token}`);
  };

  test('token có sid và phiên còn → qua, req.sessionId có giá trị', async () => {
    jest.spyOn(UserSession, 'count').mockResolvedValue(1);
    const res = await run(base(), generateAccessToken(base(), 'sid-a'));
    expect(res.status).toBe(200);
    expect(res.body.sid).toBe('sid-a');
  });

  test('token có sid nhưng phiên đã bị xoá → 401 ngay', async () => {
    jest.spyOn(UserSession, 'count').mockResolvedValue(0);
    const res = await run(base(), generateAccessToken(base(), 'sid-a'));
    expect(res.status).toBe(401);
  });

  test('token cũ không có sid → chỉ kiểm tv, không truy vấn phiên', async () => {
    const count = jest.spyOn(UserSession, 'count');
    const res = await run(base(), generateAccessToken(base()));
    expect(res.status).toBe(200);
    expect(count).not.toHaveBeenCalled();
  });
});

describe('authMiddleware — so tv với token_version', () => {
  afterEach(() => jest.restoreAllMocks());

  const appWith = (user) => {
    jest.spyOn(User, 'findByPk').mockResolvedValue(user);
    const app = express();
    app.get('/me', authMiddleware, (req, res) => res.json({ ok: true }));
    return app;
  };
  const tokenWith = (claims) => jwt.sign({ id: 7, email: 'a@example.test', role: 'customer', ...claims }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });

  test('tv khớp → qua', async () => {
    const res = await request(appWith(base({ tokenVersion: 2 }))).get('/me').set('Authorization', `Bearer ${tokenWith({ tv: 2 })}`);
    expect(res.status).toBe(200);
  });

  test('tv lệch (đã logout/đổi mật khẩu) → 401', async () => {
    const res = await request(appWith(base({ tokenVersion: 3 }))).get('/me').set('Authorization', `Bearer ${tokenWith({ tv: 2 })}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/thu hồi/);
  });

  test('token phát TRƯỚC khi có cột (không có tv) vẫn dùng được khi version = 0', async () => {
    const res = await request(appWith(base({ tokenVersion: 0 }))).get('/me').set('Authorization', `Bearer ${tokenWith({})}`);
    expect(res.status).toBe(200);
  });

  test('token cũ không có tv bị thu hồi sau lần tăng version đầu tiên', async () => {
    const res = await request(appWith(base({ tokenVersion: 1 }))).get('/me').set('Authorization', `Bearer ${tokenWith({})}`);
    expect(res.status).toBe(401);
  });

  afterAll(async () => { await sequelize.close(); });
});

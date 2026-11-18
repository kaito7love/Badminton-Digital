// Kế hoạch 37, nhóm C — R3 + R4 trên app thật, DB thử đã chạy migration 20261015100001.
const jwt = require('jsonwebtoken');
const { api, sequelize, registerCustomer, unique, tokenFor } = require('./helpers');
const AuthService = require('../src/services/AuthService');

afterAll(async () => { await sequelize.close(); });

const bearer = (t) => `Bearer ${t}`;

describe('R3: xoay vòng refresh token và ân hạn', () => {
  let me;
  let tokens;

  beforeAll(async () => {
    me = await registerCustomer(unique());
    const res = await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password });
    tokens = res.body.data;
  });

  test('hai request refresh CÙNG token đồng thời: cả hai 200, đúng một bên được refresh token mới', async () => {
    const [a, b] = await Promise.all([
      api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.refreshToken }),
      api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.refreshToken })
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const rotated = [a, b].filter((r) => typeof r.body.data.refreshToken === 'string');
    expect(rotated).toHaveLength(1);
    expect(typeof a.body.data.accessToken).toBe('string');
    expect(typeof b.body.data.accessToken).toBe('string');
    tokens = { ...tokens, refreshToken: rotated[0].body.data.refreshToken };
  });

  test('token mới (bên thắng cuộc) dùng được và xoay tiếp', async () => {
    const res = await api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.refreshToken });
    expect(res.status).toBe(200);
    expect(typeof res.body.data.refreshToken).toBe('string');
    tokens = { ...tokens, refreshToken: res.body.data.refreshToken, stale: tokens.refreshToken };
  });

  test('token cũ vẫn trong ân hạn → access token (không có refresh token mới)', async () => {
    const res = await api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.stale });
    expect(res.status).toBe(200);
    expect(res.body.data.refreshToken).toBeUndefined();
  });

  test('token cũ QUÁ ân hạn → 401', async () => {
    await sequelize.query('UPDATE user_sessions s JOIN users u ON u.id = s.user_id SET s.previous_refresh_expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE) WHERE u.phone = ?', { replacements: [me.phone] });
    const res = await api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.stale });
    expect(res.status).toBe(401);
  });

  test('token hiện tại vẫn còn hiệu lực sau khi ân hạn của token cũ đã hết', async () => {
    const res = await api().post('/api/v1/auth/refresh-token').send({ refreshToken: tokens.refreshToken });
    expect(res.status).toBe(200);
  });

  test('/auth/me không lộ trường mới (token_version, previous_*)', async () => {
    const res = await api().get('/api/v1/auth/me').set('Authorization', bearer(tokenFor(me)));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/tokenVersion|token_version|previousRefresh|previous_refresh/);
  });
});

describe('R4: access token bị thu hồi ngay', () => {
  let me;
  let deviceA;
  let deviceB;

  beforeAll(async () => {
    me = await registerCustomer(unique());
    deviceA = (await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password })).body.data;
    deviceB = (await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password })).body.data;
  });

  test('token phát trước khi có cột (không có tv) vẫn dùng được ở version 0', async () => {
    const legacy = jwt.sign({ id: me.id, email: me.email, role: 'customer' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
    const res = await api().get('/api/v1/auth/me').set('Authorization', bearer(legacy));
    expect(res.status).toBe(200);
  });

  test('cả hai thiết bị đang dùng được trước khi đổi mật khẩu', async () => {
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(deviceA.accessToken))).status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(deviceB.accessToken))).status).toBe(200);
  });

  test('B đổi mật khẩu: access token của A bị 401 NGAY, access token mới của B dùng được', async () => {
    const newPassword = 'Doi-Mat-Khau-Moi-77!';
    const change = await api().put('/api/v1/auth/change-password').set('Authorization', bearer(deviceB.accessToken))
      .send({ oldPassword: me.password, newPassword });
    expect(change.status).toBe(200);

    const a = await api().get('/api/v1/auth/me').set('Authorization', bearer(deviceA.accessToken));
    expect(a.status).toBe(401);
    const bOld = await api().get('/api/v1/auth/me').set('Authorization', bearer(deviceB.accessToken));
    expect(bOld.status).toBe(401); // chính token cũ của B cũng bị thu hồi — B phải dùng token mới
    const bNew = await api().get('/api/v1/auth/me').set('Authorization', bearer(change.body.data.accessToken));
    expect(bNew.status).toBe(200);
    me.password = newPassword;
    deviceB = { ...deviceB, ...change.body.data };
  });

  test('luồng SSE (?token=) cũng từ chối access token đã bị thu hồi', async () => {
    const res = await api().get(`/api/v1/realtime/stream?token=${encodeURIComponent(deviceA.accessToken)}`);
    expect(res.status).toBe(401);
    const gateway = await api().get('/api/v1/competition/me').set('Authorization', bearer(deviceA.accessToken));
    expect([401, 503]).toContain(gateway.status); // 503 khi tích hợp thi đấu tắt; quan trọng là KHÔNG 200
  });

  test('refresh token mới của B cấp được access token hợp lệ (mang version mới)', async () => {
    const res = await api().post('/api/v1/auth/refresh-token').send({ refreshToken: deviceB.refreshToken });
    expect(res.status).toBe(200);
    const check = await api().get('/api/v1/auth/me').set('Authorization', bearer(res.body.data.accessToken));
    expect(check.status).toBe(200);
  });

  test('logout: access token và refresh token đều hết hiệu lực ngay', async () => {
    const login = await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password });
    const { accessToken, refreshToken } = login.body.data;
    expect((await api().post('/api/v1/auth/logout').set('Authorization', bearer(accessToken))).status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(accessToken))).status).toBe(401);
    expect((await api().post('/api/v1/auth/refresh-token').send({ refreshToken })).status).toBe(401);
  });
});

// Kế hoạch 50, B2 — mỗi thiết bị một phiên. Bằng chứng "trước khi sửa": docs/05-extra/02-remediation/49-anh/r3-*.txt
// (đăng nhập thiết bị B làm refresh token của thiết bị A bị 401).
describe('B2: nhiều thiết bị cùng một tài khoản', () => {
  let me;
  // Đăng nhập qua service (cùng DB, cùng mã) cho các thiết bị "phụ": `/auth/login` giới hạn 10 lần/15 phút/IP nên không
  // thể gọi HTTP hàng chục lần. Hai test đầu và test user-agent vẫn đi qua HTTP.
  const loginAs = () => AuthService.login({ identifier: me.phone, password: me.password }, { userAgent: 'device-test' });
  const httpLogin = async () => (await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password })).body.data;
  const refresh = (refreshToken) => api().post('/api/v1/auth/refresh-token').send({ refreshToken });

  beforeAll(async () => { me = await registerCustomer(unique()); });

  test('đăng nhập thiết bị B KHÔNG làm refresh token của thiết bị A mất hiệu lực (lỗi R3 ban đầu)', async () => {
    const a = await httpLogin();
    const b = await httpLogin();
    expect(jwt.decode(a.refreshToken).sid).not.toBe(jwt.decode(b.refreshToken).sid);
    const resA = await refresh(a.refreshToken);
    expect(resA.status).toBe(200);
    expect(resA.body.data.refreshToken).toBeTruthy();
    expect((await refresh(b.refreshToken)).status).toBe(200);
  });

  test('mỗi thiết bị xoay vòng độc lập: thiết bị A xoay nhiều lần không ảnh hưởng thiết bị B', async () => {
    const a = await loginAs();
    const b = await loginAs();
    const a2 = (await refresh(a.refreshToken)).body.data;
    const a3 = (await refresh(a2.refreshToken)).body.data;
    expect(a3.refreshToken).toBeTruthy();
    expect((await refresh(b.refreshToken)).status).toBe(200);
  });

  test('đăng xuất thiết bị A chỉ cắt A: access token + refresh token của A chết, của B vẫn sống', async () => {
    const a = await loginAs();
    const b = await loginAs();
    expect((await api().post('/api/v1/auth/logout').set('Authorization', bearer(a.accessToken))).status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(a.accessToken))).status).toBe(401);
    expect((await refresh(a.refreshToken)).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(b.accessToken))).status).toBe(200);
    expect((await refresh(b.refreshToken)).status).toBe(200);
  });

  test('đổi mật khẩu ở thiết bị A: thiết bị B (cả access lẫn refresh) bị cắt, thiết bị A giữ phiên', async () => {
    const a = await loginAs();
    const b = await loginAs();
    const newPassword = 'Bon-Mua-Doi-Mat-Khau-77';
    const changed = await api().put('/api/v1/auth/change-password').set('Authorization', bearer(a.accessToken))
      .send({ oldPassword: me.password, newPassword });
    expect(changed.status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(b.accessToken))).status).toBe(401);
    expect((await refresh(b.refreshToken)).status).toBe(401);
    expect((await refresh(a.refreshToken)).status).toBe(401); // refresh token trước khi đổi cũng chết
    expect((await refresh(changed.body.data.refreshToken)).status).toBe(200); // cặp token mới của A dùng được
    me.password = newPassword;
  });

  test('quá 10 thiết bị: phiên dùng lâu nhất bị bỏ, 10 phiên mới nhất còn', async () => {
    const tokens = [];
    for (let i = 0; i < 11; i += 1) tokens.push(await loginAs());
    await expect(AuthService.refreshAccessToken(tokens[0].refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    await expect(AuthService.refreshAccessToken(tokens[10].refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
    const [[row]] = await sequelize.query('SELECT COUNT(*) AS n FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE u.phone = ?', { replacements: [me.phone] });
    expect(Number(row.n)).toBeLessThanOrEqual(10);
  });

  test('refresh token của bản cũ (không có sid) bị từ chối', async () => {
    const legacy = jwt.sign({ id: 1, jti: 'x' }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
    expect((await refresh(legacy)).status).toBe(401);
  });

  test('phiên lưu user-agent của thiết bị', async () => {
    await api().post('/api/v1/auth/login').set('User-Agent', 'Mozilla/5.0 (iPhone) B2-Test').send({ identifier: me.phone, password: me.password });
    const [[row]] = await sequelize.query('SELECT user_agent FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE u.phone = ? ORDER BY s.id DESC LIMIT 1', { replacements: [me.phone] });
    expect(row.user_agent).toBe('Mozilla/5.0 (iPhone) B2-Test');
  });
});

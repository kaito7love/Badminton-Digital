// Kế hoạch 55, M1 — danh sách thiết bị đăng nhập trên app thật + DB thử.
const { api, sequelize, registerCustomer, unique } = require('./helpers');
const AuthService = require('../src/services/AuthService');
const { UserSession, ActivityLog, User } = require('../src/models');

afterAll(async () => { await sequelize.close(); });

const bearer = (t) => `Bearer ${t}`;
// Đăng nhập qua service (không qua HTTP) để không dính limiter 10 lần/15 phút của /auth/login.
const device = async (user, userAgent) => (await AuthService.login({ identifier: user.phone, password: user.password }, { userAgent, ip: '203.0.113.7' })).accessToken;
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';

// /auth/register có limiter 5 lần/giờ/IP → chỉ tạo 4 tài khoản cho cả file, mỗi test tự mở thiết bị mới.
let u1; let u2; let u3; let u4;
beforeAll(async () => {
  u1 = await registerCustomer(unique());
  u2 = await registerCustomer(unique());
  u3 = await registerCustomer(unique());
  u4 = await registerCustomer(unique());
});

describe('GET /auth/sessions', () => {
  let a;
  beforeAll(async () => {
    a = await device(u1, CHROME);
    await device(u1, PHONE);
  });

  test('không đăng nhập → 401', async () => {
    expect((await api().get('/api/v1/auth/sessions')).status).toBe(401);
  });

  test('liệt kê đủ thiết bị của mình, đánh dấu đúng thiết bị đang dùng, che IP, không lộ token', async () => {
    const res = await api().get('/api/v1/auth/sessions').set('Authorization', bearer(a));
    expect(res.status).toBe(200);
    const list = res.body.data;
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list.filter((s) => s.current)).toHaveLength(1);
    expect(list.find((s) => s.current).device).toBe('Chrome · Windows');
    expect(list.some((s) => s.device === 'Safari · iOS' && !s.current)).toBe(true);
    expect(list.filter((s) => s.device === 'Chrome · Windows').every((s) => s.ip === '203.0.*.*')).toBe(true);
    expect(list.every((s) => s.ip === null || /\*$/.test(s.ip))).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/refresh|sid|203\.0\.113/i);
  });

  test('không thấy phiên của người khác', async () => {
    const o = await device(u2, CHROME);
    const mine = (await api().get('/api/v1/auth/sessions').set('Authorization', bearer(a))).body.data.map((s) => s.id);
    const theirs = (await api().get('/api/v1/auth/sessions').set('Authorization', bearer(o))).body.data.map((s) => s.id);
    expect(mine.some((id) => theirs.includes(id))).toBe(false);
  });
});

describe('DELETE /auth/sessions/:id', () => {
  test('đăng xuất đúng một thiết bị: token của nó chết ngay, thiết bị kia vẫn sống, có audit', async () => {
    const me = u1;
    const a = await device(me, CHROME);
    const b = await device(me, PHONE);
    const list = (await api().get('/api/v1/auth/sessions').set('Authorization', bearer(a))).body.data;
    const target = list.find((s) => !s.current);
    const res = await api().delete(`/api/v1/auth/sessions/${target.id}`).set('Authorization', bearer(a));
    expect(res.status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(b))).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(a))).status).toBe(200);
    const user = await User.findOne({ where: { phone: me.phone } });
    const row = await ActivityLog.findOne({ where: { action: 'auth.session_revoked', userId: user.id }, order: [['id', 'DESC']] });
    expect(row).not.toBeNull();
  });

  test('IDOR: xoá phiên của người khác → 404 và phiên đó vẫn còn', async () => {
    const victim = u3;
    const attacker = u2;
    const v = await device(victim, CHROME);
    const x = await device(attacker, CHROME);
    const victimSession = (await api().get('/api/v1/auth/sessions').set('Authorization', bearer(v))).body.data[0];
    const res = await api().delete(`/api/v1/auth/sessions/${victimSession.id}`).set('Authorization', bearer(x));
    expect(res.status).toBe(404);
    expect(await UserSession.count({ where: { id: victimSession.id } })).toBe(1);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(v))).status).toBe(200);
  });

  test.each(['abc', '0', '-1', '99999999999', '1.5'])('id %s → 400 (không phải 500)', async (id) => {
    const a = await device(u1, CHROME);
    expect((await api().delete(`/api/v1/auth/sessions/${id}`).set('Authorization', bearer(a))).status).toBe(400);
  });

  test('không đăng nhập → 401', async () => {
    expect((await api().delete('/api/v1/auth/sessions/1')).status).toBe(401);
  });
});

describe('POST /auth/sessions/revoke-others', () => {
  test('giữ thiết bị này, bỏ mọi thiết bị khác; không đụng người khác', async () => {
    const me = u4;
    const bystander = u2;
    const keep = await device(me, CHROME);
    const gone1 = await device(me, PHONE);
    const gone2 = await device(me, MAC);
    const safe = await device(bystander, CHROME);
    const res = await api().post('/api/v1/auth/sessions/revoke-others').set('Authorization', bearer(keep));
    expect(res.status).toBe(200);
    expect(res.body.data.revoked).toBeGreaterThanOrEqual(2);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(keep))).status).toBe(200);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(gone1))).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(gone2))).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer(safe))).status).toBe(200);
    const left = (await api().get('/api/v1/auth/sessions').set('Authorization', bearer(keep))).body.data;
    expect(left).toHaveLength(1);
  });
});

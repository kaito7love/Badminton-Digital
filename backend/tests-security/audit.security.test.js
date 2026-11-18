// Kế hoạch 44, phần A — nhật ký kiểm toán toàn hệ thống, trên DB thử đã migrate (20261118100003) + seed.
const fs = require('fs');
const path = require('path');
const { api, bearer, tokenFor, DEMO, registerCustomer, unique, sequelize } = require('./helpers');

afterAll(async () => { await sequelize.close(); });

const q = (sql, replacements = []) => sequelize.query(sql, { replacements, type: 'SELECT' });
const insertLog = (fields) => sequelize.query(
  `INSERT INTO activity_logs (user_id, branch_id, action, target_type, outcome, ip, user_agent, request_id, new_values, created_at, updated_at)
   VALUES (:userId, :branchId, :action, :targetType, :outcome, :ip, :userAgent, :requestId, :newValues, NOW(), NOW())`,
  { replacements: { userId: null, branchId: null, targetType: 'test', outcome: 'success', ip: null, userAgent: null, requestId: null, newValues: null, ...fields } }
);
const admin = () => ({ Authorization: bearer('admin') });

describe('Ghi nhật ký xác thực', () => {
  let me;
  beforeAll(async () => { me = await registerCustomer(unique()); });

  test('đăng nhập đúng → auth.login_succeeded có IP, thiết bị, không chứa mật khẩu', async () => {
    const res = await api().post('/api/v1/auth/login').set('User-Agent', 'Audit-Test-UA/1.0').send({ identifier: me.phone, password: me.password });
    expect(res.status).toBe(200);
    const [row] = await q('SELECT * FROM activity_logs WHERE action = ? AND user_id = ? ORDER BY id DESC LIMIT 1', ['auth.login_succeeded', me.id]);
    expect(row).toBeTruthy();
    expect(row.outcome).toBe('success');
    expect(row.ip).toBeTruthy();
    expect(row.user_agent).toBe('Audit-Test-UA/1.0');
    expect(JSON.stringify(row)).not.toContain(me.password);
  });

  test('đăng nhập sai → auth.login_failed outcome=failure, định danh đã che, không có mật khẩu', async () => {
    const res = await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: 'Sai-Mat-Khau-123' });
    expect(res.status).toBe(401);
    const rows = await q('SELECT * FROM activity_logs WHERE action = ? ORDER BY id DESC LIMIT 1', ['auth.login_failed']);
    const row = rows[0];
    expect(row.outcome).toBe('failure');
    const nv = typeof row.new_values === 'string' ? JSON.parse(row.new_values) : row.new_values;
    expect(nv.reason).toBe('bad_credentials');
    expect(nv.identifier).toBe(`${me.phone.slice(0, 3)}***${me.phone.slice(-3)}`);
    const dump = JSON.stringify(row);
    expect(dump).not.toContain(me.phone);
    expect(dump).not.toContain('Sai-Mat-Khau-123');
  });

  test('sai liên tiếp cùng tài khoản + IP → chỉ MỘT dòng (chống tràn bảng)', async () => {
    const before = (await q("SELECT COUNT(*) AS n FROM activity_logs WHERE action = 'auth.login_failed'"))[0].n;
    for (let i = 0; i < 5; i += 1) await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: `Sai-${i}-Mat-Khau-9` });
    const after = (await q("SELECT COUNT(*) AS n FROM activity_logs WHERE action = 'auth.login_failed'"))[0].n;
    expect(Number(after) - Number(before)).toBeLessThanOrEqual(1);
  });

  test('đăng xuất → auth.logout', async () => {
    const login = await api().post('/api/v1/auth/login').send({ identifier: me.phone, password: me.password });
    await api().post('/api/v1/auth/logout').set('Authorization', `Bearer ${login.body.data.accessToken}`);
    const rows = await q('SELECT * FROM activity_logs WHERE action = ? AND user_id = ? ORDER BY id DESC LIMIT 1', ['auth.logout', me.id]);
    expect(rows).toHaveLength(1);
  });
});

describe('setting.updated: giá trị cũ → mới', () => {
  test('PUT /settings ghi dòng nhật ký có key, cũ, mới và IP', async () => {
    const before = (await q("SELECT value FROM settings WHERE `key` = 'discount_policy'"))[0];
    const res = await api().put('/api/v1/settings').set(admin()).send({ key: 'discount_policy', value: { employeeMaxPercent: 17 } });
    expect(res.status).toBe(200);
    const [row] = await q("SELECT * FROM activity_logs WHERE action = 'setting.updated' ORDER BY id DESC LIMIT 1");
    const newV = typeof row.new_values === 'string' ? JSON.parse(row.new_values) : row.new_values;
    const oldV = typeof row.old_values === 'string' ? JSON.parse(row.old_values) : row.old_values;
    expect(newV).toMatchObject({ key: 'discount_policy', value: { employeeMaxPercent: 17 } });
    expect(oldV.key).toBe('discount_policy');
    expect(row.ip).toBeTruthy();
    expect(row.user_id).toBe(DEMO.admin.id);
    // trả lại giá trị cũ để không ảnh hưởng test khác
    const prev = before ? (typeof before.value === 'string' ? JSON.parse(before.value) : before.value) : { employeeMaxPercent: 10 };
    await api().put('/api/v1/settings').set(admin()).send({ key: 'discount_policy', value: { employeeMaxPercent: prev.employeeMaxPercent ?? 10 } });
  });
});

describe('/audit — phân quyền', () => {
  const urls = ['/api/v1/audit/logs', '/api/v1/audit/logs/1', '/api/v1/audit/facets', '/api/v1/audit/summary', '/api/v1/audit/export'];

  test.each(urls)('không token → 401: %s', async (url) => {
    expect((await api().get(url)).status).toBe(401);
  });
  test.each(urls.flatMap((u) => ['customer', 'employeeCn1', 'managerCn2'].map((who) => [who, u])))('%s → 403: %s', async (who, url) => {
    expect((await api().get(url).set('Authorization', bearer(who))).status).toBe(403);
  });
  test('admin → 200 ở mọi route', async () => {
    for (const url of ['/api/v1/audit/logs', '/api/v1/audit/facets', '/api/v1/audit/summary']) {
      expect((await api().get(url).set(admin())).status).toBe(200);
    }
  });
});

describe('/audit — dữ liệu và bộ lọc', () => {
  const tag = `req-${Date.now()}`;
  beforeAll(async () => {
    await insertLog({ branchId: 1, action: 'booking.created', requestId: tag, ip: '10.9.9.1', userAgent: 'UA-1' });
    await insertLog({ branchId: 2, action: 'booking.cancelled', requestId: tag, ip: '10.9.9.2', userAgent: 'UA-2' });
    await insertLog({ branchId: 3, action: 'auth.login_failed', outcome: 'failure', ip: '10.9.9.3', userAgent: '=cmd|\' /C calc\'!A0' });
  });

  const get = (qs) => api().get(`/api/v1/audit/logs?${qs}`).set(admin());

  test('admin thấy dòng của NHIỀU chi nhánh cùng lúc, kèm IP và thiết bị', async () => {
    const res = await get(`requestId=${tag}`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.branchId).sort()).toEqual([1, 2]);
    expect(res.body.data.map((r) => r.ip).sort()).toEqual(['10.9.9.1', '10.9.9.2']);
  });
  test('lọc theo nhóm action (auth.*) và outcome', async () => {
    const res = await get('action=auth.*&outcome=failure&limit=100');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((r) => r.action.startsWith('auth.') && r.outcome === 'failure')).toBe(true);
  });
  test('lọc nhiều action cách nhau dấu phẩy', async () => {
    const res = await get(`requestId=${tag}&action=booking.created,booking.cancelled`);
    expect(res.body.data).toHaveLength(2);
  });
  test('lọc theo IP và chi nhánh', async () => {
    expect((await get('ip=10.9.9.2')).body.data.every((r) => r.ip === '10.9.9.2')).toBe(true);
    expect((await get(`requestId=${tag}&branchId=2`)).body.data).toHaveLength(1);
  });
  test('khoảng ngày: hôm nay có, năm 2000 không', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    expect((await get(`requestId=${tag}&from=${today}&to=${today}`)).body.data.length).toBe(2);
    expect((await get(`requestId=${tag}&from=2000-01-01&to=2000-01-02`)).body.data.length).toBe(0);
  });
  test('tham số sai → 400, không phải 500', async () => {
    for (const qs of ['from=abc', 'to=2026-13-45', 'limit=101', 'outcome=maybe', 'branchId=abc', 'actorId=-1', 'targetId=99999999999', 'ip=' + 'x'.repeat(46)]) {
      expect((await get(qs)).status).toBe(400);
    }
  });
  test('chuỗi giống SQL trong ô tìm/hành động không phá truy vấn', async () => {
    expect((await get("q=' OR 1=1 --")).status).toBe(200);
    expect((await get("action=x'; DROP TABLE activity_logs;--")).status).toBe(200);
    expect(Number((await q('SELECT COUNT(*) AS n FROM activity_logs'))[0].n)).toBeGreaterThan(0);
  });
  test('chi tiết một dòng kèm các dòng CÙNG requestId', async () => {
    const list = await get(`requestId=${tag}&action=booking.created`);
    const res = await api().get(`/api/v1/audit/logs/${list.body.data[0].id}`).set(admin());
    expect(res.status).toBe(200);
    expect(res.body.data.entry.action).toBe('booking.created');
    expect(res.body.data.related.map((r) => r.action)).toEqual(['booking.cancelled']);
  });
  test('dòng không tồn tại → 404; id sai → 400', async () => {
    expect((await api().get('/api/v1/audit/logs/2147483647').set(admin())).status).toBe(404);
    expect((await api().get('/api/v1/audit/logs/abc').set(admin())).status).toBe(400);
  });
  test('facets trả action có thật, chi nhánh và vai trò', async () => {
    const res = await api().get('/api/v1/audit/facets').set(admin());
    expect(res.body.data.actions).toEqual(expect.arrayContaining(['auth.login_failed', 'booking.created']));
    expect(res.body.data.branches.length).toBeGreaterThan(1);
    expect(res.body.data.roles).toEqual(expect.arrayContaining(['admin', 'customer']));
  });
  test('summary có số đăng nhập thất bại 24 giờ', async () => {
    const res = await api().get('/api/v1/audit/summary').set(admin());
    expect(res.body.data.failedLogins).toBeGreaterThanOrEqual(1);
  });
});

describe('/audit/export — CSV', () => {
  test('có BOM, dòng tiêu đề, vô hiệu ô công thức, và tự ghi audit.exported', async () => {
    const res = await api().get('/api/v1/audit/export?action=auth.login_failed&limit=100').set(admin()).buffer(true).parse((r, cb) => {
      const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    const text = res.body.toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xFEFF);
    expect(text.split('\r\n')[0]).toContain('Hành động');
    // ô thiết bị "=cmd|..." phải được thêm dấu ' phía trước, không còn là công thức
    expect(text).not.toMatch(/,=cmd/);
    expect(text).toContain("'=cmd");
    const [row] = await q("SELECT * FROM activity_logs WHERE action = 'audit.exported' ORDER BY id DESC LIMIT 1");
    expect(row.user_id).toBe(DEMO.admin.id);
  });
  test('bộ lọc sai ở /export → 400', async () => {
    expect((await api().get('/api/v1/audit/export?from=abc').set(admin())).status).toBe(400);
  });
});

describe('Chỉ-ghi-thêm và quyền xem IP', () => {
  test('không có route sửa/xoá nhật ký: mọi router liên quan chỉ có GET', () => {
    for (const file of ['auditRoutes.js', 'activityLogRoutes.js']) {
      const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'routes', file), 'utf8');
      expect(src).not.toMatch(/router\.(put|patch|delete|post)\(/);
    }
  });
  test('quản lý chi nhánh vẫn xem /activity-logs của chi nhánh mình nhưng KHÔNG thấy IP/thiết bị', async () => {
    await insertLog({ branchId: 2, action: 'court.updated', ip: '10.7.7.7', userAgent: 'UA-secret' });
    const res = await api().get('/api/v1/activity-logs?limit=100').set('Authorization', bearer('managerCn2')).set('X-Branch-Id', '2');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toContain('10.7.7.7');
    expect(JSON.stringify(res.body)).not.toContain('UA-secret');
  });
  test('nhân viên không vào được audit (đối chứng với token ký tay)', async () => {
    const t = tokenFor(DEMO.employeeCn1);
    expect((await api().get('/api/v1/audit/logs').set('Authorization', `Bearer ${t}`)).status).toBe(403);
  });
});

// Kế hoạch 44, phần B — chuông thông báo nhân sự, trên DB thử đã migrate (20261118100003/4) + seed.
const { api, bearer, DEMO, sequelize } = require('./helpers');

afterAll(async () => { await sequelize.close(); });

const TAG = 900000 + (Date.now() % 90000); // mã đơn/đối tượng riêng của lần chạy này để nhận ra dòng của mình
let seq = 0;
const insertLog = ({ userId = null, branchId = 1, action, targetId = null, newValues = null, createdAt = null }) => sequelize.query(
  `INSERT INTO activity_logs (user_id, branch_id, action, target_type, target_id, outcome, new_values, created_at, updated_at)
   VALUES (:userId, :branchId, :action, 'test', :targetId, 'success', :newValues, COALESCE(:createdAt, NOW()), NOW())`,
  { replacements: { userId, branchId, action, targetId, newValues: newValues ? JSON.stringify(newValues) : null, createdAt } }
);
const orderEvent = (branchId, extra = {}) => { seq += 1; return { id: TAG + seq, event: insertLog({ branchId, action: 'sales_order.placed_online', targetId: TAG + seq, ...extra }) }; };
const resetSeen = () => sequelize.query('UPDATE users SET notifications_seen_log_id = 0 WHERE id IN (1,2,3,4,5,6)');
const inbox = (who, qs = '', branch) => api().get(`/api/v1/inbox${qs}`).set('Authorization', bearer(who)).set(branch ? { 'X-Branch-Id': String(branch) } : {});
const bodies = (res) => res.body.data.items.map((i) => i.body);
const has = (res, id) => bodies(res).some((b) => b.includes(`#${id}`));

beforeAll(resetSeen);

describe('/inbox — phân quyền', () => {
  test('không token → 401; khách → 403', async () => {
    expect((await api().get('/api/v1/inbox')).status).toBe(401);
    expect((await api().get('/api/v1/inbox').set('Authorization', bearer('customer'))).status).toBe(403);
    expect((await api().put('/api/v1/inbox/read').set('Authorization', bearer('customer'))).status).toBe(403);
  });
  test('nhân viên, quản lý, admin → 200', async () => {
    for (const who of ['employeeCn1', 'managerCn2', 'admin']) expect((await inbox(who)).status).toBe(200);
  });
  test('tham số sai → 400', async () => {
    expect((await inbox('employeeCn1', '?limit=51')).status).toBe(400);
    expect((await inbox('employeeCn1', '?group=zzz')).status).toBe(400);
    expect((await inbox('employeeCn1', '?unread=maybe')).status).toBe(400);
  });
});

describe('/inbox — ai thấy gì', () => {
  test('nhân viên chi nhánh 1 thấy đơn online của CN1 nhưng KHÔNG thấy của CN2', async () => {
    const a = orderEvent(1); const b = orderEvent(2); await Promise.all([a.event, b.event]);
    const res = await inbox('employeeCn1', '?limit=50');
    expect(res.status).toBe(200);
    expect(has(res, a.id)).toBe(true);
    expect(has(res, b.id)).toBe(false);
    const res2 = await inbox('employeeCn2', '?limit=50');
    expect(has(res2, b.id)).toBe(true);
    expect(has(res2, a.id)).toBe(false);
  });
  test('admin xem GỘP mọi chi nhánh', async () => {
    const a = orderEvent(1); const b = orderEvent(2); await Promise.all([a.event, b.event]);
    const res = await inbox('admin', '?limit=50');
    expect(has(res, a.id) && has(res, b.id)).toBe(true);
  });
  test('hoá đơn huỷ: quản lý và admin thấy, nhân viên KHÔNG', async () => {
    seq += 1; const id = TAG + seq;
    await insertLog({ branchId: 2, action: 'invoice.voided', targetId: id, newValues: { reason: 'test' } });
    const has2 = (res) => bodies(res).some((b) => b.includes(`#${id}`));
    expect(has2(await inbox('managerCn2', '?limit=50'))).toBe(true);
    expect(has2(await inbox('admin', '?limit=50'))).toBe(true);
    expect(has2(await inbox('employeeCn2', '?limit=50'))).toBe(false);
  });
  test('sự kiện bảo mật (đổi cài đặt) chỉ admin thấy', async () => {
    await insertLog({ branchId: null, action: 'setting.updated', newValues: { key: `k-${TAG}`, value: 1 } });
    const titles = async (who) => (await inbox(who, '?limit=50&group=security')).body.data?.items?.map((i) => i.body) ?? [];
    expect((await titles('admin')).some((b) => b.includes(`k-${TAG}`))).toBe(true);
    expect((await titles('managerCn2')).length).toBe(0);
    expect((await titles('employeeCn2')).length).toBe(0);
  });
  test('khách đặt sân → nhân viên thấy; nhân viên đặt hộ → KHÔNG báo', async () => {
    await insertLog({ userId: DEMO.customer.id, branchId: 1, action: 'booking.created', newValues: { courtId: 1, bookingDate: '2031-03-15', startTime: '19:00:00', endTime: '20:00:00' } });
    await insertLog({ userId: DEMO.employeeCn2.id, branchId: 1, action: 'booking.created', newValues: { courtId: 1, bookingDate: '2031-03-16', startTime: '19:00:00', endTime: '20:00:00' } });
    const res = await inbox('employeeCn1', '?limit=50&group=booking');
    expect(bodies(res).some((b) => b.includes('15/03/2031'))).toBe(true);
    expect(bodies(res).some((b) => b.includes('16/03/2031'))).toBe(false);
  });
  test('không tự nhận thông báo do chính mình gây ra', async () => {
    const mine = orderEvent(1, { userId: DEMO.employeeCn1.id }); await mine.event;
    expect(has(await inbox('employeeCn1', '?limit=50'), mine.id)).toBe(false);
    expect(has(await inbox('admin', '?limit=50'), mine.id)).toBe(true); // người khác vẫn thấy
  });
  test('đăng nhập thất bại dồn dập (≥ 5 trong 10 phút) → MỘT thông báo gộp cho admin, không cho quản lý', async () => {
    for (let i = 0; i < 5; i += 1) await insertLog({ branchId: null, action: 'auth.login_failed' });
    const adminRes = await inbox('admin', '?limit=50&group=security');
    const bursts = adminRes.body.data.items.filter((i) => i.action === 'auth.login_failed');
    expect(bursts).toHaveLength(1);
    expect(bursts[0].body).toMatch(/lần đăng nhập thất bại/);
    expect((await inbox('managerCn2', '?limit=50')).body.data.items.some((i) => i.action === 'auth.login_failed')).toBe(false);
  });
  test('sự kiện quá 14 ngày không còn trong chuông', async () => {
    seq += 1; const id = TAG + seq;
    await insertLog({ branchId: 1, action: 'sales_order.placed_online', targetId: id, createdAt: new Date(Date.now() - 20 * 86400000) });
    expect(has(await inbox('employeeCn1', '?limit=50'), id)).toBe(false);
  });
});

describe('/inbox — mốc đã xem riêng từng người', () => {
  beforeAll(resetSeen);

  test('đọc hết → unreadCount về 0; sự kiện mới → tăng lại; người khác không bị ảnh hưởng', async () => {
    const first = orderEvent(1); await first.event;
    const beforeA = (await inbox('employeeCn1')).body.data;
    expect(beforeA.unreadCount).toBeGreaterThan(0);
    expect(beforeA.items.find((i) => i.body.includes(`#${first.id}`)).unread).toBe(true);

    expect((await api().put('/api/v1/inbox/read').set('Authorization', bearer('employeeCn1')).set('X-Branch-Id', '1')).status).toBe(200);
    const afterA = (await inbox('employeeCn1')).body.data;
    expect(afterA.unreadCount).toBe(0);
    expect(afterA.items.every((i) => i.unread === false)).toBe(true);

    const second = orderEvent(1); await second.event;
    expect((await inbox('employeeCn1')).body.data.unreadCount).toBe(1);
    expect((await inbox('admin')).body.data.unreadCount).toBeGreaterThan(0); // admin chưa đọc gì
  });
  test('mốc đã xem không bao giờ lùi', async () => {
    const [[before]] = await sequelize.query('SELECT notifications_seen_log_id AS n FROM users WHERE id = ?', { replacements: [DEMO.employeeCn1.id] });
    await api().put('/api/v1/inbox/read').set('Authorization', bearer('employeeCn1')).set('X-Branch-Id', '1');
    const [[after]] = await sequelize.query('SELECT notifications_seen_log_id AS n FROM users WHERE id = ?', { replacements: [DEMO.employeeCn1.id] });
    expect(after.n).toBeGreaterThanOrEqual(before.n);
  });
  test('/auth/me không đòi hỏi trường mới và vẫn 200', async () => {
    expect((await api().get('/api/v1/auth/me').set('Authorization', bearer('employeeCn1'))).status).toBe(200);
  });
});

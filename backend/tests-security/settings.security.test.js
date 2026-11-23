// Kế hoạch 62 — màn hình Cài đặt chính sách: chỉ admin ghi được, khung giờ vô nghĩa bị chặn và KHÔNG đổi setting, mỗi lần lưu có nhật ký.
const { api, bearer, sequelize } = require('./helpers');

afterAll(async () => { await sequelize.close(); });

const q = (sql) => sequelize.query(sql, { type: 'SELECT' });
const hours = async () => (await q("SELECT value FROM settings WHERE `key` = 'operating_hours'"))[0]?.value;
const put = (who, body, path = '/api/v1/settings') => api().put(path).set('Authorization', bearer(who)).send(body);

describe('Cài đặt chính sách', () => {
  test.each(['employeeCn1', 'managerCn2'])('%s không ghi được cài đặt (403)', async (who) => {
    const res = await put(who, { key: 'booking_policy', value: { maxActivePerCustomer: 1 } });
    expect(res.status).toBe(403);
  });

  test('khung giờ vô nghĩa → 400 ở cả hai đường, setting không đổi', async () => {
    const before = JSON.stringify(await hours());
    const bad = { open: '23:00', close: '05:00' };
    const a = await put('admin', { key: 'operating_hours', value: bad });
    expect(a.status).toBe(400);
    expect(JSON.stringify(a.body)).toContain('Giờ đóng cửa phải sau giờ mở cửa');
    const b = await put('admin', bad, '/api/v1/settings/operating-hours');
    expect(b.status).toBe(400);
    const c = await put('admin', { key: 'operating_hours', value: { open: '06:00', close: '22:00', peak_start: '17:00', peak_end: '23:00' } });
    expect(c.status).toBe(400);
    expect(JSON.stringify(await hours())).toBe(before);
  });

  test('khung hợp lệ lưu được, có dòng nhật ký, rồi khôi phục', async () => {
    const before = await hours();
    const prev = typeof before === 'string' ? JSON.parse(before) : before;
    const next = { ...prev, open: '06:00', close: '22:00', peak_start: '17:00', peak_end: '21:00' };
    const res = await put('admin', { key: 'operating_hours', value: next });
    expect(res.status).toBe(200);
    const logs = await q("SELECT action FROM activity_logs WHERE action LIKE 'setting%' ORDER BY id DESC LIMIT 1");
    expect(logs.length).toBe(1);
    await put('admin', { key: 'operating_hours', value: prev });
  });
});

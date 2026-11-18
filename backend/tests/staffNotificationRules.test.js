// Kế hoạch 44, phần B — bảng "ai thấy sự kiện nào" và nội dung thông báo nhân sự. Không cần DB.
const fs = require('fs');
const path = require('path');
const { RULES, LOGIN_BURST, GROUPS, rulesFor, actionsFor, matches, groupOf } = require('../src/utils/staffNotificationRules');
const { buildStaffNotification } = require('../src/utils/staffNotificationMessages');

describe('ma trận vai trò × sự kiện', () => {
  const ADMIN_ONLY = ['payment.webhook_rejected', 'setting.updated', 'auth.password_reset_completed'];
  const MANAGER_UP = ['invoice.voided', 'payment.discount_applied', 'stock_movement.adjusted', 'employee.created', 'employee.updated', 'employee.deleted'];
  const EVERYONE = ['booking.created', 'booking.cancelled', 'booking.expired', 'sales_order.placed_online', 'sales_order.cancelled_by_customer', 'sales_order.expired_unpaid', 'payment.webhook_confirmed'];

  test('nhân viên KHÔNG BAO GIỜ nhận loại dành cho quản lý hay admin', () => {
    const forbidden = [...ADMIN_ONLY, ...MANAGER_UP, LOGIN_BURST.action];
    for (const action of forbidden) expect(actionsFor('employee')).not.toContain(action);
  });
  test('quản lý không nhận loại chỉ dành cho admin', () => {
    for (const action of [...ADMIN_ONLY, LOGIN_BURST.action]) expect(actionsFor('branch_manager')).not.toContain(action);
    for (const action of MANAGER_UP) expect(actionsFor('branch_manager')).toContain(action);
  });
  test('admin nhận tất cả loại thường; đăng nhập thất bại dồn dập là loại riêng chỉ admin', () => {
    for (const action of [...EVERYONE, ...MANAGER_UP, ...ADMIN_ONLY]) expect(actionsFor('admin')).toContain(action);
    expect(LOGIN_BURST.roles).toEqual(['admin']);
  });
  test('mọi vai nhân sự đều nhận nhóm sự kiện vận hành chung', () => {
    for (const role of ['employee', 'branch_manager', 'admin']) for (const action of EVERYONE) expect(actionsFor(role)).toContain(action);
  });
  test('khách và vai lạ không nhận gì', () => {
    expect(actionsFor('customer')).toEqual([]);
    expect(actionsFor('hacker')).toEqual([]);
    expect(matches('customer', 'booking.created', 'customer')).toBe(false);
  });
  test('đặt/huỷ sân chỉ báo khi do KHÁCH làm, không báo khi nhân viên đặt hộ', () => {
    expect(matches('employee', 'booking.created', 'customer')).toBe(true);
    expect(matches('employee', 'booking.created', 'employee')).toBe(false);
    expect(matches('employee', 'booking.created', undefined)).toBe(false);
    expect(matches('employee', 'booking.expired', undefined)).toBe(true); // hệ thống tự huỷ vẫn báo
  });
  test('mỗi rule có nhóm hợp lệ, không trùng action', () => {
    const actions = RULES.map((r) => r.action);
    expect(new Set(actions).size).toBe(actions.length);
    for (const r of RULES) expect(GROUPS).toContain(r.group);
    expect(groupOf('setting.updated')).toBe('security');
    expect(groupOf('auth.login_failed')).toBe('security');
    expect(groupOf('khong.co')).toBeNull();
  });
  test('rulesFor trả bản mới mỗi lần (không lộ mảng nội bộ để sửa)', () => {
    expect(rulesFor('admin')).not.toBe(rulesFor('admin'));
  });
});

describe('khoá tên action: mọi action trong bảng phải CÓ THẬT trong mã nguồn', () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const files = walk(path.join(__dirname, '..', 'src')).filter((f) => f.endsWith('.js') && !/staffNotification|migrations|docs/.test(f));
  const source = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

  test.each([...RULES.map((r) => r.action), LOGIN_BURST.action])('%s được ghi ở đâu đó trong src/', (action) => {
    expect(source).toMatch(new RegExp(`['"\`]${action.replace('.', '\\.')}['"\`]`));
  });
});

describe('buildStaffNotification', () => {
  const courtNames = { 1: 'Sân số 1' };
  test('khách đặt sân → có tên sân, ngày, giờ và liên kết /bookings', () => {
    const n = buildStaffNotification({ action: 'booking.created', newValues: { courtId: 1, bookingDate: '2026-11-20', startTime: '19:00:00', endTime: '20:00:00' } }, { courtNames });
    expect(n.title).toBe('Khách đặt sân mới');
    expect(n.body).toBe('Sân số 1 · 20/11/2026 · 19:00–20:00 đang chờ xác nhận.');
    expect(n.link).toBe('/bookings');
  });
  test('đổi cài đặt chỉ nêu tên khoá, không lộ giá trị', () => {
    const n = buildStaffNotification({ action: 'setting.updated', oldValues: { key: 'discount_policy', value: { employeeMaxPercent: 10 } }, newValues: { key: 'discount_policy', value: { employeeMaxPercent: 99 } } });
    expect(n.body).toContain('discount_policy');
    expect(n.body).not.toContain('99');
    expect(n.link).toBe('/audit');
  });
  test('đăng nhập dồn dập nêu số lần', () => {
    const n = buildStaffNotification({ action: 'auth.login_failed', newValues: { count: 7, minutes: 10 } });
    expect(n.body).toContain('7 lần');
  });
  test('không rò IP/thiết bị/mật khẩu dù có trong newValues', () => {
    const n = buildStaffNotification({ action: 'invoice.voided', targetId: 5, newValues: { reason: 'khách đổi ý', ip: '1.2.3.4', password: 'x' } });
    expect(JSON.stringify(n)).not.toMatch(/1\.2\.3\.4|password/);
    expect(n.body).toContain('#5');
  });
  test('thiếu dữ liệu vẫn dựng được, không ném lỗi', () => {
    for (const r of RULES) expect(() => buildStaffNotification({ action: r.action })).not.toThrow();
    expect(() => buildStaffNotification({ action: 'la.hoac.moi' })).not.toThrow();
  });
  test('mọi thông báo có tiêu đề không rỗng và liên kết bắt đầu bằng /', () => {
    for (const r of RULES) {
      const n = buildStaffNotification({ action: r.action, targetId: 1 });
      expect(n.title.length).toBeGreaterThan(3);
      expect(n.link.startsWith('/')).toBe(true);
    }
  });
});

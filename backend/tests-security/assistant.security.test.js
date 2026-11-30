// Kế hoạch 77 §6 mục 5: trợ lý ảo trên app THẬT + MySQL thật + assistant-service THẬT (chạy trong tiến trình test),
// chỉ có model AI là giả — kịch bản đọc lệnh "GỌI <công cụ> <json>" trong câu hỏi, nên test điều khiển được model sẽ gọi gì.
// Điều cần chứng minh: trợ lý không bao giờ biết nhiều hơn người đang chat, vì mọi số liệu đi qua API app chính bằng
// CHÍNH token của người đó — kể cả khi lớp trên (gateway / vai trò khai báo) bị qua mặt.
const http = require('http');
const path = require('path');

const SECRET = 'bi-mat-chung-cua-test-tro-ly-0123456789abcdef';
const SVC = path.join(__dirname, '..', '..', 'services', 'assistant-service', 'src');
const { createApp: createAssistantApp } = require(path.join(SVC, 'app'));
const { createFakeProvider } = require(path.join(SVC, 'providers', 'fake'));
const { createMemoryUsageStore } = require(path.join(SVC, 'usage', 'usageStore'));
const { createAppClient } = require(path.join(SVC, 'appClient'));

// Model giả: "GỌI doanh_thu {"chiNhanhId":1}" → gọi công cụ; sau khi có kết quả → trả nguyên kết quả dạng JSON.
const provider = createFakeProvider({
  script: ({ messages }) => {
    const last = messages[messages.length - 1];
    if (last.role === 'tool') return { text: JSON.stringify(last.results.map((r) => ({ name: r.name, result: r.result }))) };
    const m = /^GỌI (\w+)\s*(.*)$/.exec(last.text);
    if (!m) return { text: 'không gọi gì' };
    return { toolCalls: [{ id: 'c1', name: m[1], args: m[2] ? JSON.parse(m[2]) : {} }] };
  }
});

let assistantServer;
let backendServer;
let backendUrl;
let assistantUrl;
const appClientRef = { current: null };

// Cấu hình cổng phải có TRƯỚC khi nạp server.js — cổng của service đặt trước, service tự biết cổng app sau.
const assistantStarted = new Promise((resolve) => {
  const app = createAssistantApp({
    config: {
      version: 'test',
      sharedSecret: SECRET,
      timezone: 'Asia/Ho_Chi_Minh',
      limits: { dailyModelCalls: 1000, userMessagesPerDay: 1000, maxToolSteps: 3, maxMessageChars: 1000, maxHistoryTurns: 10, maxHistoryChars: 24000 }
    },
    provider,
    usage: createMemoryUsageStore(),
    appClient: { get: (...a) => appClientRef.current.get(...a) },
    logger: { info() {}, warn() {}, error() {} }
  });
  assistantServer = app.listen(0, '127.0.0.1', () => {
    assistantUrl = `http://127.0.0.1:${assistantServer.address().port}`;
    resolve();
  });
});

let H;
beforeAll(async () => {
  await assistantStarted;
  process.env.ASSISTANT_SERVICE_URL = assistantUrl;
  process.env.ASSISTANT_SHARED_SECRET = SECRET;
  H = require('./helpers');
  backendServer = http.createServer(H.app);
  await new Promise((r) => backendServer.listen(0, '127.0.0.1', r));
  backendUrl = `http://127.0.0.1:${backendServer.address().port}`;
  appClientRef.current = createAppClient({ baseUrl: backendUrl, timeoutMs: 10000 });
});
afterAll(async () => {
  // Jest chạy các file của tầng này trong CÙNG tiến trình (maxWorkers 1) — không để cấu hình trợ lý lọt sang file sau.
  delete process.env.ASSISTANT_SERVICE_URL;
  delete process.env.ASSISTANT_SHARED_SECRET;
  await new Promise((r) => backendServer.close(r));
  await new Promise((r) => assistantServer.close(r));
});

const ask = (who, message, extraHeaders = {}) =>
  H.api().post('/api/v1/assistant/chat').set('Authorization', H.bearer(who)).set(extraHeaders).send({ message });
const toolOut = (res) => JSON.parse(res.body.data.reply)[0].result;

test('trợ lý đã bật trên app thật', async () => {
  const r = await H.api().get('/api/v1/assistant/status');
  expect(r.body.data).toEqual({ enabled: true, available: true });
});

test('quản lý chi nhánh 2: doanh thu trợ lý đưa ra = đúng số app trả cho chính người đó (chi nhánh 2)', async () => {
  const r = await ask('managerCn2', 'GỌI doanh_thu {"tuNgay":"2026-01-01","denNgay":"2026-12-31","gopTheo":"monthly"}');
  expect(r.status).toBe(200);
  const viaBot = toolOut(r);
  const direct = await H.api()
    .get('/api/v1/reports/revenue')
    .query({ period: 'monthly', from: '2026-01-01', to: '2026-12-31' })
    .set('Authorization', H.bearer('managerCn2'));
  expect(direct.status).toBe(200);
  const expected = direct.body.data.reduce((s, x) => s + Number(x.totalRevenue), 0);
  expect(viaBot.tongDoanhThu).toBe(expected);
  expect(r.body.data.sources).toEqual([{ path: '/reports', label: 'Báo Cáo' }]);
});

test('quản lý chi nhánh 2 gửi X-Branch-Id=1 qua cổng → 403 ngay ở app, không tới trợ lý', async () => {
  const before = provider.calls.length;
  const r = await ask('managerCn2', 'GỌI doanh_thu', { 'X-Branch-Id': '1' });
  expect(r.status).toBe(403);
  expect(provider.calls.length).toBe(before);
});

test('quản lý chi nhánh 2 bảo model truyền chiNhanhId=1 → công cụ từ chối (không có tham số đó với vai trò này)', async () => {
  const out = toolOut(await ask('managerCn2', 'GỌI doanh_thu {"chiNhanhId":1}'));
  expect(out.loi).toMatch(/Tham số không hợp lệ/);
});

test('LỚP HAI: gateway bị qua mặt (gọi thẳng service, khai vai trò admin) nhưng token là của quản lý chi nhánh 2 → app chính vẫn trả 403', async () => {
  const res = await fetch(`${assistantUrl}/v1/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-assistant-secret': SECRET,
      authorization: H.bearer('managerCn2'),
      'x-user-id': String(H.DEMO.managerCn2.id),
      'x-user-role': 'admin'
    },
    body: JSON.stringify({ message: 'GỌI doanh_thu {"chiNhanhId":1}' })
  }).then((x) => x.json());
  const out = JSON.parse(res.data.reply)[0].result;
  expect(out.maLoi).toBe(403);
  expect(out.loi).toMatch(/^Hệ thống từ chối/);
  expect(out.tongDoanhThu).toBeUndefined();
});

test('nhân viên: model không được đưa công cụ doanh thu; cố gọi → bị từ chối; app cũng chặn /reports', async () => {
  const before = provider.calls.length;
  const out = toolOut(await ask('employeeCn1', 'GỌI doanh_thu'));
  expect(out.loi).toMatch(/không có cho vai trò/);
  const offered = provider.calls[before].tools.map((t) => t.name);
  expect(offered).not.toContain('doanh_thu');
  expect(offered).not.toContain('tong_quan_hom_nay');
  expect((await H.api().get('/api/v1/reports/dashboard').set('Authorization', H.bearer('employeeCn1'))).status).toBe(403);
});

// ── Đợt 2: trợ lý thi đấu cho khách ──
test('khách: chỉ được đưa 5 công cụ thi đấu; cố gọi công cụ nhân viên → từ chối; gửi X-Branch-Id → 403 ở app', async () => {
  const before = provider.calls.length;
  const r = await ask('customer', 'GỌI lich_dat');
  expect(r.status).toBe(200);
  expect(toolOut(r).loi).toMatch(/không có cho vai trò/);
  expect(provider.calls[before].tools.map((t) => t.name)).toEqual(['giai_dang_mo', 'giao_luu_sap_toi', 'dang_ky_cua_toi', 'diem_trinh_cua_toi', 'luat_thi_dau']);
  expect(provider.calls[before].system).toMatch(/Trợ lý thi đấu/);
  const withBranch = await ask('customer', 'GỌI giai_dang_mo', { 'X-Branch-Id': '1' });
  expect(withBranch.status).toBe(403);
});

test('khách: dịch vụ thi đấu tắt (tầng này không cấu hình thi đấu) → công cụ báo lỗi rõ, không sập', async () => {
  const out = toolOut(await ask('customer', 'GỌI giai_dang_mo'));
  expect(out.maLoi).toBe(503);
  expect(out.loi).toMatch(/^Không lấy được dữ liệu/);
});

test('LỚP HAI cho khách: gọi thẳng service khai vai trò nhân viên nhưng token là của khách → app chính trả 403 cho dữ liệu vận hành', async () => {
  const res = await fetch(`${assistantUrl}/v1/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-assistant-secret': SECRET,
      authorization: H.bearer('customer'),
      'x-user-id': String(H.DEMO.customer.id),
      'x-user-role': 'employee'
    },
    body: JSON.stringify({ message: 'GỌI tinh_trang_san' })
  }).then((x) => x.json());
  const out = JSON.parse(res.data.reply)[0].result;
  expect(out.maLoi).toBe(403);
  expect(out.san).toBeUndefined();
});

// Ngày theo giờ chi nhánh (VN), không theo giờ máy.
const vnDay = (offsetDays) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + offsetDays * 86400000));

test('dữ liệu gửi cho model không chứa tên / số điện thoại khách (lịch đặt, sân đang chơi, phiên đã đóng)', async () => {
  // Tự tạo dữ liệu có tên + số điện thoại như quầy làm thật: một lịch đặt 3 ngày tới, một sân mở cho khách vãng lai rồi đóng.
  const auth = H.bearer('employeeCn1');
  const stamp = String(Date.now()).slice(-7);
  const guest = { name: `Khách Riêng Tư ${stamp}`, phone: `0916${stamp}` };
  const day = vnDay(3);
  let booking;
  for (let h = 6; h <= 21 && !booking; h += 1) {
    const hh = (x) => `${String(x).padStart(2, '0')}:00`;
    const r = await H.api().post('/api/v1/bookings').set('Authorization', auth)
      .send({ courtId: 1, bookingDate: day, startTime: hh(h), endTime: hh(h + 1), customerName: guest.name, customerPhone: guest.phone });
    if (r.status === 201) booking = r.body.data;
  }
  expect(booking).toBeDefined();

  const courts = await H.api().get('/api/v1/courts').set('Authorization', auth);
  const free = courts.body.data.find((c) => c.state === 'AVAILABLE');
  expect(free).toBeDefined();
  const walkIn = { name: `Vãng Lai Bí Mật ${stamp}`, phone: `0917${stamp}` };
  const opened = await H.api().post(`/api/v1/courts/${free.id}/open`).set('Authorization', auth).send({ guestName: walkIn.name, guestPhone: walkIn.phone });
  expect(opened.status).toBe(201);

  const pii = [guest.name, guest.phone, walkIn.name, walkIn.phone, 'Khách Riêng Tư', 'Vãng Lai Bí Mật'];
  const before = provider.calls.length;
  const lich = toolOut(await ask('employeeCn1', `GỌI lich_dat {"ngay":"${day}"}`));
  expect(lich.soLich).toBeGreaterThan(0);
  const san = toolOut(await ask('employeeCn1', 'GỌI tinh_trang_san'));
  expect(san.san.find((s) => s.san === free.name).hienTai).toBe('đang có người chơi');

  const closed = await H.api().post(`/api/v1/courts/${free.id}/close`).set('Authorization', auth).send({});
  expect([200, 201]).toContain(closed.status);
  const phien = toolOut(await ask('employeeCn1', 'GỌI lich_su_phien'));
  expect(phien.soPhien).toBeGreaterThan(0);

  const sent = JSON.stringify(provider.calls.slice(before));
  for (const v of pii) expect(sent).not.toContain(v);
  // …trong khi app chính trả các thông tin đó cho nhân viên (trên giao diện) — tức là phần rút gọn mới là thứ chặn.
  const raw = await H.api().get('/api/v1/bookings').query({ date: day }).set('Authorization', auth);
  expect(JSON.stringify(raw.body.data)).toContain(guest.phone);

  await H.api().delete(`/api/v1/bookings/${booking.id}`).set('Authorization', auth);
});

test('đăng xuất thiết bị → token chết → trợ lý cũng không lấy được dữ liệu (app trả 401 cho lời gọi lại)', async () => {
  const login = await H.api().post('/api/v1/auth/login').set('X-Forwarded-For', '198.18.77.77').send({ identifier: 'employee.q3@badminton.com', password: 'Employee@123' });
  expect(login.status).toBe(200);
  const token = login.body.data.accessToken;
  const ok = await H.api().post('/api/v1/assistant/chat').set('Authorization', `Bearer ${token}`).send({ message: 'GỌI tinh_trang_san' });
  expect(ok.status).toBe(200);
  expect(Array.isArray(toolOut(ok).san)).toBe(true);

  // Gateway kiểm token trước → 401 ngay (trình duyệt sẽ refresh). Gọi thẳng service bằng token đã chết → app từ chối lời gọi lại.
  await H.api().post('/api/v1/auth/logout').set('Authorization', `Bearer ${token}`).send({ refreshToken: login.body.data.refreshToken });
  expect((await H.api().post('/api/v1/assistant/chat').set('Authorization', `Bearer ${token}`).send({ message: 'GỌI tinh_trang_san' })).status).toBe(401);
  const direct = await fetch(`${assistantUrl}/v1/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-assistant-secret': SECRET, authorization: `Bearer ${token}`, 'x-user-id': '4', 'x-user-role': 'employee' },
    body: JSON.stringify({ message: 'GỌI tinh_trang_san' })
  }).then((x) => x.json());
  const out = JSON.parse(direct.data.reply)[0].result;
  expect(out.maLoi).toBe(401);
  expect(out.san).toBeUndefined();
});

test('service trợ lý chết giữa chừng → cổng 503, các trang khác của app vẫn chạy', async () => {
  await new Promise((r) => assistantServer.close(r));
  const r = await ask('employeeCn1', 'GỌI tinh_trang_san');
  expect(r.status).toBe(503);
  expect(r.body.code).toBe('ASSISTANT_UNAVAILABLE');
  expect((await H.api().get('/api/v1/courts').set('Authorization', H.bearer('employeeCn1'))).status).toBe(200);
  // Mở lại để afterAll đóng được.
  await new Promise((resolve) => { assistantServer = http.createServer().listen(0, '127.0.0.1', resolve); });
});

// Chụp TRƯỚC / SAU trên Chrome thật cho cả 4 mục (giai đoạn B + kế hoạch 44).
// Chạy: node chup-truoc-sau.js truoc|sau   (truoc = code của nhánh backup, sau = nhánh ghép; backend :5000 + Vite :5174 phải chạy đúng code đó)
// Cần: Chrome, DB đã seed (khách 0903333333/Customer@123, admin 0901111111/Admin@123, nhân viên employee@badminton.com/Employee@123), Node >= 22.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const LABEL = process.argv[2];
if (!['truoc', 'sau'].includes(LABEL)) throw new Error('Dùng: node chup-truoc-sau.js truoc|sau');
const OUT = __dirname;
const BACKEND = path.join(__dirname, '..', '..', '..', '..', 'backend');
const BASE = process.env.BASE || 'http://localhost:5174';
const API = process.env.API || 'http://localhost:5000/api/v1';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9336;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { label: LABEL, at: new Date().toISOString() };

const api = async (method, url, body, token) => {
  const res = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const prep = (...args) => JSON.parse(execFileSync('node', [path.join(__dirname, 'prep-reminder.js'), ...args], { cwd: BACKEND, env: { ...process.env, DB_NAME: process.env.DB_NAME || 'bd_b2_test' } }).toString().trim().split('\n').pop());

// ---- CDP tối giản -----------------------------------------------------------------------------------------------------
const attach = async (wsUrl) => {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); } else if (d.method) events.push(d); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  return {
    send, ev, events,
    go: async (p, wait = 3000) => { await send('Page.navigate', { url: `${BASE}${p}` }); await sleep(wait); },
    shot: async (name) => fs.writeFileSync(path.join(OUT, `${LABEL}-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    where: () => ev('location.pathname + location.search'),
    close: () => ws.close()
  };
};
const login = async (p, identifier, password) => {
  await p.go('/login', 2500);
  await p.ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const i = document.querySelectorAll('input'); set(i[0], ${JSON.stringify(identifier)}); set(i[1], ${JSON.stringify(password)}); document.querySelector('button[type=submit], form button').click(); })()`);
  await sleep(3500);
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-ts-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--window-size=1366,768', 'about:blank'], { stdio: 'ignore' });
  let version;
  for (let i = 0; i < 80; i++) { try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
  const browser = await attach(version.webSocketDebuggerUrl).catch(() => null);
  // Mỗi "thiết bị" là một browser context riêng (localStorage tách biệt).
  const newDevice = async () => {
    const bw = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r) => (bw.onopen = r));
    const call = (method, params) => new Promise((r) => { const i = Math.floor(Math.random() * 1e9); bw.addEventListener('message', function h(m) { const d = JSON.parse(m.data); if (d.id === i) { bw.removeEventListener('message', h); r(d.result); } }); bw.send(JSON.stringify({ id: i, method, params })); });
    const { browserContextId } = await call('Target.createBrowserContext', {});
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    bw.close();
    return attach(`ws://127.0.0.1:${PORT}/devtools/page/${targetId}`);
  };
  if (browser) browser.close();

  // ===== 1. B1 — lỗi trong modal: alert() hay toast ==================================================================
  const admin = await newDevice();
  await login(admin, '0901111111', 'Admin@123');
  await admin.go('/retail', 3500);
  await admin.ev(`[...document.querySelectorAll('button')].find((b) => /Mã giảm giá/.test(b.textContent)).click()`); await sleep(1500);
  await admin.ev(`[...document.querySelectorAll('button')].find((b) => /Thêm mã giảm giá/.test(b.textContent)).click()`); await sleep(800);
  admin.send('Runtime.evaluate', { expression: `(() => { const f = document.querySelector('form'); f.noValidate = true; f.requestSubmit(); })()` }); // không await: alert() chặn trang
  await sleep(1000);
  const dlg = admin.events.find((e) => e.method === 'Page.javascriptDialogOpening');
  log.b1 = { hopThoaiAlert: dlg ? dlg.params.message : null };
  if (dlg) await admin.send('Page.handleJavaScriptDialog', { accept: true });
  await sleep(500);
  log.b1.thongBaoTrongTrang = await admin.ev(`[...document.querySelectorAll('[role=status],[role=alert]')].map((e) => e.textContent.trim())`);
  await admin.shot('1-b1-loi-trong-modal');

  // ===== 2. Menu admin: chuông + Nhật Ký Hệ Thống + Thông Báo ========================================================
  await admin.go('/dashboard', 3500);
  log.menu = await admin.ev(`({ links: [...document.querySelectorAll('a')].map((a) => a.textContent.trim()).filter((t) => /Nhật Ký|Thông Báo/.test(t)), chuong: !!document.querySelector('button[aria-label^="Thông báo"]') })`);
  await admin.shot('2-menu-admin');
  await admin.go('/audit', 3000);
  log.auditPath = await admin.where();
  log.auditHasTitle = await admin.ev(`/Nhật Ký Hệ Thống/.test(document.querySelector('h1')?.textContent || '')`);
  await admin.shot('3-trang-audit');

  // ===== 3. B2 — hai thiết bị cùng một tài khoản =====================================================================
  const a = await newDevice();
  await login(a, '0903333333', 'Customer@123');
  await a.go('/my-bookings', 3000);
  log.b2 = { thietBiA_saDangNhap: await a.where() };
  await a.shot('4-b2-thiet-bi-A-dang-nhap');
  const b = await newDevice();
  await login(b, '0903333333', 'Customer@123');
  await b.go('/my-bookings', 3000);
  log.b2.thietBiB_saDangNhap = await b.where();
  await b.shot('5-b2-thiet-bi-B-dang-nhap');
  // Thiết bị A: access token hết hạn → app phải dùng refresh token của A để xin phiên mới.
  await a.ev(`localStorage.setItem('access_token', 'het-han')`);
  await a.go('/my-bookings', 4000);
  log.b2.thietBiA_sauKhiBDangNhap = await a.where();
  log.b2.thietBiA_conDangNhap = !/login/.test(log.b2.thietBiA_sauKhiBDangNhap);
  await a.shot('6-b2-thiet-bi-A-sau-khi-B-dang-nhap');

  // ===== 4. B3 — nhắc lịch trước giờ chơi ============================================================================
  const made = prep('make');
  log.b3 = { lichTao: made.id, quet: prep('run') };
  const cust = await newDevice();
  await login(cust, '0903333333', 'Customer@123');
  await cust.go('/notifications', 3500);
  log.b3.thongBaoCuaKhach = await cust.ev(`[...document.querySelectorAll('li')].slice(0, 5).map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`);
  await cust.shot('7-b3-thong-bao-cua-khach');
  prep('clean', String(made.id));

  // ===== 5. Kế hoạch 44 — khách đặt sân, nhân viên có thấy chuông không ==============================================
  const token = (await api('POST', '/auth/login', { identifier: '0903333333', password: 'Customer@123' })).body.data.accessToken;
  const date = new Date(Date.now() + 6 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
  for (let hour = 6; hour < 22; hour += 1) {
    const r = await api('POST', '/bookings', { courtId: 1, bookingDate: date, startTime: `${String(hour).padStart(2, '0')}:00:00`, endTime: `${String(hour + 1).padStart(2, '0')}:00:00` }, token);
    if (r.status === 201) { log.datSan = { id: r.body.data.id, date, hour }; break; }
  }
  const emp = await newDevice();
  await login(emp, 'employee@badminton.com', 'Employee@123');
  await emp.go('/bookings', 3500);
  log.chuongNhanVien = { coChuong: await emp.ev(`!!document.querySelector('button[aria-label^="Thông báo"]')`), chamDo: await emp.ev(`document.querySelector('[data-testid=inbox-badge]')?.textContent || null`) };
  await emp.shot('8-nhan-vien-sau-khi-khach-dat-san');

  fs.writeFileSync(path.join(OUT, `${LABEL}-log.json`), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

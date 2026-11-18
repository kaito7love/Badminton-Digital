// Chụp bằng chứng chuông thông báo nhân sự (kế hoạch 44, phần B) trên Chrome thật.
// Luồng: khách đặt sân qua API → nhân viên chi nhánh 1 thấy chấm đỏ ở chuông → mở chuông → /inbox → đọc hết.
// Chạy: node chup-inbox.js  (cần Chrome, backend :5000 (DB đã seed), Vite :5174; Node >= 22)
// Ghi ra: inbox-1-chuong-co-cham-do.png, inbox-2-bang-tha-xuong.png, inbox-3-trang-inbox.png, inbox-4-da-doc-het.png,
//         inbox-5-admin-bao-mat.png, inbox-6-dien-thoai.png, inbox-log.json
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const API = process.env.API || 'http://localhost:5000/api/v1';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = {};

const api = async (method, url, body, token) => {
  const res = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

(async () => {
  // 1. Khách đặt sân (thử vài khung giờ cho tới khi trống)
  const login = await api('POST', '/auth/login', { identifier: '0903333333', password: 'Customer@123' });
  const token = login.body.data.accessToken;
  const date = new Date(Date.now() + 5 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
  for (let hour = 6; hour < 22; hour += 1) {
    const r = await api('POST', '/bookings', { courtId: 1, bookingDate: date, startTime: `${String(hour).padStart(2, '0')}:00:00`, endTime: `${String(hour + 1).padStart(2, '0')}:00:00` }, token);
    if (r.status === 201) { log.booking = { id: r.body.data.id, date, hour }; break; }
  }
  if (!log.booking) throw new Error('Không đặt được sân để tạo thông báo');

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-inbox-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--window-size=1366,768', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 80; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(500); } }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const shot = async (name) => fs.writeFileSync(path.join(OUT, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const loginUi = async (identifier, password) => {
    await send('Page.navigate', { url: `${BASE}/login` }); await sleep(2500);
    await ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      const i = document.querySelectorAll('input'); set(i[0], ${JSON.stringify(identifier)}); set(i[1], ${JSON.stringify(password)}); document.querySelector('button[type=submit], form button').click(); })()`);
    await sleep(3500);
  };
  const badge = () => ev(`document.querySelector('[data-testid=inbox-badge]')?.textContent || null`);

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

  // 2. Nhân viên chi nhánh 1
  await loginUi('employee@badminton.com', 'Employee@123');
  await send('Page.navigate', { url: `${BASE}/bookings` }); await sleep(3500);
  log.employeeBadgeBefore = await badge();
  await shot('inbox-1-chuong-co-cham-do.png');
  await ev(`document.querySelector('button[aria-haspopup=true][aria-label^="Thông báo"]').click()`); await sleep(800);
  log.panel = await ev(`document.querySelector('#inbox-panel')?.innerText.replace(/\\s+/g, ' ').trim()`);
  await shot('inbox-2-bang-tha-xuong.png');
  await ev(`document.querySelector('#inbox-panel a[href="/inbox"]').click()`); await sleep(2500);
  log.inboxPage = await ev(`document.querySelector('h1')?.innerText + ' | ' + [...document.querySelectorAll('li')].slice(0, 5).map((li) => li.innerText.replace(/\\s+/g, ' ').trim()).join(' || ')`);
  await shot('inbox-3-trang-inbox.png');
  await ev(`[...document.querySelectorAll('button')].find((b) => /Đánh dấu đã đọc hết/.test(b.textContent)).click()`); await sleep(2500);
  log.employeeBadgeAfter = await badge();
  log.unreadAfter = await ev(`[...document.querySelectorAll('button')].find((b) => /Đánh dấu đã đọc hết/.test(b.textContent))?.disabled`);
  await shot('inbox-4-da-doc-het.png');

  // 3. Điện thoại (cùng nhân viên)
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `${BASE}/inbox` }); await sleep(3000);
  log.mobileOverflow = await ev(`document.documentElement.scrollWidth > window.innerWidth`);
  await shot('inbox-6-dien-thoai.png');

  // 4. Admin: nhóm Bảo mật
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await ev(`localStorage.clear(); sessionStorage.clear()`);
  await loginUi('0901111111', 'Admin@123');
  await send('Page.navigate', { url: `${BASE}/inbox` }); await sleep(3000);
  await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Bảo mật').click()`); await sleep(1500);
  log.adminSecurity = await ev(`[...document.querySelectorAll('li')].slice(0, 6).map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`);
  await shot('inbox-5-admin-bao-mat.png');

  fs.writeFileSync(path.join(OUT, 'inbox-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  ws.close(); chrome.kill();
})().catch((e) => { console.error(e); process.exit(1); });

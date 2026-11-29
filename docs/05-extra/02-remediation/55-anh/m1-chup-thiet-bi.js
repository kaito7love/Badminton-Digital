// M1 (kế hoạch 55): đi luồng THẬT trên Chrome — 3 "thiết bị" (3 browser context) cùng một tài khoản khách.
// A xem danh sách → A đăng xuất B bằng nút → B bị đá ra → A đăng xuất các thiết bị khác → C bị đá ra → A (laptop và điện thoại).
// Chạy: node m1-chup-thiet-bi.js   (backend :5000 + Vite :5174 chạy code của nhánh; DB đã seed; Node >= 22)
// Ghi ảnh m1-*.png và m1-log.json cạnh tệp này. Dọn phiên cũ của khách demo trước khi chạy (bằng backend/node_modules).
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BACKEND = path.join(__dirname, '..', '..', '..', '..', 'backend');
const BASE = process.env.BASE || 'http://localhost:5174';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9337;
const PHONE = '0903333333';
const PASSWORD = 'Customer@123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { at: new Date().toISOString() };

execFileSync('node', ['-e', `
  require('dotenv').config();
  const { sequelize } = require('./src/models');
  sequelize.query("DELETE s FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE u.phone = '${PHONE}'").then(() => sequelize.close());
`], { cwd: BACKEND, env: { ...process.env, DB_NAME: process.env.DB_NAME || 'bd_b2_test' } });

const attach = async (wsUrl, width = 1366, height = 900, mobile = false) => {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  return {
    send, ev,
    go: async (p, wait = 3000) => { await send('Page.navigate', { url: `${BASE}${p}` }); await sleep(wait); },
    shot: async (name) => fs.writeFileSync(path.join(OUT, `m1-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    where: () => ev('location.pathname'),
    scrollToDevices: () => ev(`document.querySelector('#devices-title')?.scrollIntoView({ block: 'center' })`),
    devices: () => ev(`[...document.querySelectorAll('li[data-testid^=device-]')].map((li) => ({ id: Number(li.dataset.sessionId), current: li.dataset.testid === 'device-current', text: li.innerText.replace(/\\s+/g, ' ').trim() }))`),
    click: (expr) => ev(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`)
  };
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-m1-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let version;
  for (let i = 0; i < 80; i++) { try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
  const newDevice = async (w, h, mobile) => {
    const bw = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r) => (bw.onopen = r));
    const call = (method, params) => new Promise((r) => { const i = Math.floor(Math.random() * 1e9); bw.addEventListener('message', function h2(m) { const d = JSON.parse(m.data); if (d.id === i) { bw.removeEventListener('message', h2); r(d.result); } }); bw.send(JSON.stringify({ id: i, method, params })); });
    const { browserContextId } = await call('Target.createBrowserContext', {});
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    bw.close();
    return attach(`ws://127.0.0.1:${PORT}/devtools/page/${targetId}`, w, h, mobile);
  };
  const login = async (p) => {
    await p.go('/login', 2500);
    await p.ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      const i = document.querySelectorAll('input'); set(i[0], ${JSON.stringify(PHONE)}); set(i[1], ${JSON.stringify(PASSWORD)}); document.querySelector('button[type=submit], form button').click(); })()`);
    await sleep(3500);
  };
  const meStatus = (p) => p.ev(`fetch('/api/v1/auth/me', { headers: { Authorization: 'Bearer ' + localStorage.getItem('access_token') } }).then((r) => r.status)`);
  const mySessionId = (p) => p.ev(`fetch('/api/v1/auth/sessions', { headers: { Authorization: 'Bearer ' + localStorage.getItem('access_token') } }).then((r) => r.json()).then((j) => j.data.find((s) => s.current)?.id)`);

  const A = await newDevice(); const B = await newDevice(); const C = await newDevice();
  await login(A); await login(B); await login(C);
  log.idB = await mySessionId(B); log.idC = await mySessionId(C);

  // 1. A xem danh sách
  await A.go('/account', 4000); await A.scrollToDevices(); await sleep(500);
  log.truocKhiXoa = await A.devices();
  await A.shot('1-danh-sach-3-thiet-bi');

  // 2. A đăng xuất B bằng nút
  const clickedB = await A.click(`document.querySelector('[data-session-id="${log.idB}"] button')`);
  await sleep(2500); await A.scrollToDevices(); await sleep(400);
  log.sauKhiXoaB = { bamDuocNut: clickedB, danhSach: await A.devices() };
  await A.shot('2-sau-khi-dang-xuat-B');
  log.B = { meStatus: await meStatus(B) };
  await B.go('/my-bookings', 4000);
  log.B.duongDanSauKhiTaiLai = await B.where();
  await B.shot('3-thiet-bi-B-bi-da-ra');
  log.C = { meStatusConSong: await meStatus(C) };

  // 3. A đăng xuất các thiết bị khác
  const clickedOthers = await A.click(`[...document.querySelectorAll('button')].find((b) => /Đăng xuất \\d+ thiết bị khác/.test(b.textContent))`);
  await sleep(2500); await A.scrollToDevices(); await sleep(400);
  log.sauKhiXoaTatCa = { bamDuocNut: clickedOthers, danhSach: await A.devices(), nutConLai: await A.ev(`!![...document.querySelectorAll('button')].find((b) => /thiết bị khác/.test(b.textContent))`) };
  await A.shot('4-chi-con-thiet-bi-nay');
  log.C.meStatusSauKhiXoaTatCa = await meStatus(C);
  await C.go('/my-bookings', 4000);
  log.C.duongDanSauKhiTaiLai = await C.where();
  await C.shot('5-thiet-bi-C-bi-da-ra');
  log.A = { meStatus: await meStatus(A) };

  // 4. Điện thoại: đăng nhập 2 thiết bị rồi xem thẻ trên màn 390 px
  const P = await newDevice(390, 844, true); const Q = await newDevice();
  await login(P); await login(Q);
  await P.go('/account', 4000); await P.scrollToDevices(); await sleep(500);
  log.dienThoai = { danhSach: await P.devices(), tranNgang: await P.ev(`document.documentElement.scrollWidth > document.documentElement.clientWidth`) };
  await P.shot('6-dien-thoai');

  fs.writeFileSync(path.join(OUT, 'm1-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

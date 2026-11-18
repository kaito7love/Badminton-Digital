// Chụp bằng chứng SAU B1: lỗi trong modal hiện toast, không còn hộp thoại alert() (kế hoạch 50).
// Chạy: node chup-alert.js  (cần Chrome, backend :5000 và Vite :5174 đang chạy; Node >= 22 có sẵn WebSocket)
// Ghi ra: toast-voucher-1/2-*.png, toast-voucher-log.json
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-alert-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 80; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(500); }
  }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const events = []; const log = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); }
    else if (d.method) events.push(d);
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const shot = async (name) => fs.writeFileSync(path.join(OUT, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/login` }); await sleep(2500);
  await ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const i = document.querySelectorAll('input'); set(i[0], '0901111111'); set(i[1], 'Admin@123'); document.querySelector('button[type=submit], form button').click(); })()`);
  await sleep(3500);
  await send('Page.navigate', { url: `${BASE}/retail` }); await sleep(3500);
  await ev(`[...document.querySelectorAll('button')].find((b) => /Mã giảm giá/.test(b.textContent)).click()`); await sleep(1500);
  await ev(`[...document.querySelectorAll('button')].find((b) => /Thêm mã giảm giá/.test(b.textContent)).click()`); await sleep(800);
  await shot('toast-voucher-1-modal-mo.png');
  // Gửi form trống từ TRONG modal: trước B1 đây là alert() chặn trang; sau B1 là toast không chặn.
  // Tắt kiểm tra HTML của trình duyệt để chạm đúng nhánh `if` của trang (mã trống): trước B1 là alert(), sau B1 là toast.
  await ev(`(() => { const f = document.querySelector('form'); f.noValidate = true; f.requestSubmit(); })()`);
  await sleep(800);
  const dlg = events.find((e) => e.method === 'Page.javascriptDialogOpening');
  const toastText = await ev(`[...document.querySelectorAll('[role=status],[role=alert]')].map((e) => e.textContent.trim())`);
  log.push({ at: new Date().toISOString(), url: `${BASE}/retail (tab Mã giảm giá, modal Thêm mã, gửi form trống, bỏ kiểm tra HTML)`, dialog: dlg ? dlg.params : null, toasts: toastText });
  await shot('toast-voucher-2-sau-khi-gui-form-trong.png');
  fs.writeFileSync(path.join(OUT, 'toast-voucher-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  ws.close(); chrome.kill();
})().catch((e) => { console.error(e); process.exit(1); });

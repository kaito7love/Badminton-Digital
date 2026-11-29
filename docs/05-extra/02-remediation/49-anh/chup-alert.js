// Chụp bằng chứng: trang Cài đặt báo lỗi bằng alert() gốc của trình duyệt.
// Chạy: node chup-alert.js  (cần Chrome, backend :5000 và Vite :5174 đang chạy; Node >= 22 có sẵn WebSocket)
// Ghi ra: alert-settings-1-truoc-khi-bam.png, alert-settings-2-sau-khi-dong-hop-thoai.png, alert-settings-log.json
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
  await send('Page.navigate', { url: `${BASE}/settings` }); await sleep(3500);
  // Nhập 150% (ngoài 0–100) rồi bấm Lưu
  await ev(`(() => { const el = document.getElementById('employee-max-discount'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '150'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  await shot('alert-settings-1-truoc-khi-bam.png');
  // Không await: click chạy đồng bộ vào alert() nên Runtime.evaluate chỉ trả lời sau khi hộp thoại được đóng.
  send('Runtime.evaluate', { expression: `[...document.querySelectorAll('button')].find((b) => /Lưu/.test(b.textContent)).click()` });
  await sleep(800);
  const dlg = events.find((e) => e.method === 'Page.javascriptDialogOpening');
  log.push({ at: new Date().toISOString(), url: `${BASE}/settings`, input: '150', dialog: dlg ? dlg.params : null });
  if (dlg) await send('Page.handleJavaScriptDialog', { accept: true });
  await sleep(500);
  await shot('alert-settings-2-sau-khi-dong-hop-thoai.png');
  fs.writeFileSync(path.join(OUT, 'alert-settings-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  ws.close(); chrome.kill();
})().catch((e) => { console.error(e); process.exit(1); });

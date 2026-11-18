// Chụp bằng chứng trang /audit (kế hoạch 44, phần A) trên Chrome thật.
// Chạy: node chup-audit.js  (cần Chrome, backend :5000 đã có dữ liệu nhật ký, Vite :5174; Node >= 22)
// Ghi ra: audit-1-tong-quan.png, audit-2-loc-xac-thuc-that-bai.png, audit-3-chi-tiet.png, audit-4-dien-thoai.png, audit-log.json
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-audit-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--window-size=1366,768', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 80; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(500); }
  }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const log = {};
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); }
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const shot = async (name) => fs.writeFileSync(path.join(OUT, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  // Tìm select theo nhãn của một option (thanh bên cũng có một select chi nhánh nên không dùng chỉ số).
  const setSelect = (optionText, value) => ev(`(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.text.includes(${JSON.stringify(optionText)}))); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(value)}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/login` }); await sleep(2500);
  await ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const i = document.querySelectorAll('input'); set(i[0], '0901111111'); set(i[1], 'Admin@123'); document.querySelector('button[type=submit], form button').click(); })()`);
  await sleep(3500);
  await send('Page.navigate', { url: `${BASE}/audit` }); await sleep(3500);
  log.menu = await ev(`[...document.querySelectorAll('a')].map((a) => a.textContent.trim()).filter((t) => /Nhật Ký/.test(t))`);
  log.cards = await ev(`[...document.querySelectorAll('p')].filter((p) => /24 giờ/.test(p.textContent)).map((p) => p.textContent + ' = ' + p.nextElementSibling?.textContent)`);
  log.rowsAll = await ev(`document.querySelectorAll('tbody tr').length`);
  await shot('audit-1-tong-quan.png');

  // Nhóm hành động = Xác thực, kết quả = Thất bại
  await setSelect('Xác thực', 'auth.*'); await sleep(800);
  await setSelect('Thất bại', 'failure'); await sleep(1500);
  log.rowsFiltered = await ev(`[...document.querySelectorAll('tbody tr')].map((tr) => tr.innerText.replace(/\\s+/g, ' ').trim())`);
  await shot('audit-2-loc-xac-thuc-that-bai.png');

  // Mở chi tiết dòng đầu
  await ev(`document.querySelector('tbody tr').click()`); await sleep(1500);
  log.detail = await ev(`document.querySelector('aside[aria-label="Chi tiết dòng nhật ký"]')?.innerText.replace(/\\s+/g, ' ').trim()`);
  await shot('audit-3-chi-tiet.png');

  // Điện thoại
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `${BASE}/audit` }); await sleep(3500);
  log.mobileOverflow = await ev(`document.documentElement.scrollWidth > window.innerWidth`);
  await shot('audit-4-dien-thoai.png');

  fs.writeFileSync(path.join(OUT, 'audit-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  ws.close(); chrome.kill();
})().catch((e) => { console.error(e); process.exit(1); });

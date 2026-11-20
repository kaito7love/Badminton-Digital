// M3 (kế hoạch 55), phần B1: đi qua các trang đã bỏ alert() trên Chrome THẬT, kích hoạt lỗi/cảnh báo và ghi lại toast.
// Lỗi mạng được giả bằng CDP Fetch (mọi yêu cầu ghi + yêu cầu /export trả 400 kèm câu "LỖI THỬ"), nên toast hiện đúng nhánh `catch` của trang.
// Cảnh báo kiểm tra dữ liệu (warning) không cần mạng. Mỗi trang: chụp ảnh lúc toast hiện + đếm hộp thoại gốc (`Page.javascriptDialogOpening`) — phải là 0.
// Chạy: node m3-b1-toast-cac-trang.js   (backend :5000 + Vite :5174; DB đã seed; Node >= 22). Ghi m3-b1-*.png và m3-b1-log.json.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9339;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { at: new Date().toISOString(), trang: {} };

const attach = async (wsUrl) => {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const events = [];
  let failMode = false;
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = async (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); return; }
    if (d.method === 'Fetch.requestPaused') {
      const { requestId, request } = d.params;
      const isApi = /\/api\/v1\//.test(request.url) && !/\/auth\//.test(request.url);
      const shouldFail = failMode && isApi && (request.method !== 'GET' || /\/export/.test(request.url));
      if (shouldFail) {
        send('Fetch.fulfillRequest', { requestId, responseCode: 400, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify({ success: false, data: null, message: 'LỖI THỬ: máy chủ từ chối yêu cầu', errors: null })).toString('base64') });
      } else send('Fetch.continueRequest', { requestId });
    } else if (d.method) events.push(d);
  };
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/*', requestStage: 'Request' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const p = {
    send, ev, events,
    fail: (on) => { failMode = on; },
    go: async (u, wait = 3000) => { await send('Page.navigate', { url: `${BASE}${u}` }); await sleep(wait); },
    shot: async (name) => fs.writeFileSync(path.join(OUT, `m3-b1-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    // Bấm nút (hoặc thẻ <a>) hiển thị đầu tiên có chữ khớp; trả về chữ của nút đã bấm hoặc null.
    clickText: (re, root = 'document') => ev(`(() => { const rx = new RegExp(${JSON.stringify(re)});
      const el = [...${root}.querySelectorAll('button, a')].find((b) => rx.test(b.textContent) && b.offsetParent !== null && !b.disabled);
      if (!el) return null; el.click(); return el.textContent.trim().slice(0, 60); })()`),
    // Gửi form hiển thị cuối cùng trong DOM (modal mở sau cùng), bỏ kiểm tra HTML5 để lỗi đi tới logic của trang.
    submitLast: () => ev(`(() => { const forms = [...document.querySelectorAll('form')].filter((f) => f.offsetParent !== null); const f = forms[forms.length - 1]; if (!f) return false; f.noValidate = true; f.requestSubmit(); return true; })()`),
    toasts: () => ev(`[...document.querySelectorAll('[role=status],[role=alert]')].filter((e) => e.querySelector('button[aria-label="Đóng thông báo"]')).map((e) => e.textContent.replace('✕', '').trim())`),
    confirmDanger: () => ev(`(() => { const d = document.querySelector('[role=alertdialog], [role=dialog][aria-labelledby=confirm-host-title]'); if (!d) return false; const b = [...d.querySelectorAll('button')]; b[b.length - 1].click(); return d.querySelector('h2')?.textContent; })()`)
  };
  return p;
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-m3-'));
  const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let version;
  for (let i = 0; i < 80; i++) { try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
  const bw = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r) => (bw.onopen = r));
  const call = (method, params) => new Promise((r) => { const i = Math.floor(Math.random() * 1e9); bw.addEventListener('message', function h(m) { const d = JSON.parse(m.data); if (d.id === i) { bw.removeEventListener('message', h); r(d.result); } }); bw.send(JSON.stringify({ id: i, method, params })); });
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const P = await attach(`ws://127.0.0.1:${PORT}/devtools/page/${targetId}`);

  // Đăng nhập admin (không giả lỗi).
  await P.go('/login', 2500);
  await P.ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const i = document.querySelectorAll('input'); set(i[0], '0901111111'); set(i[1], 'Admin@123'); document.querySelector('button[type=submit], form button').click(); })()`);
  await sleep(3500);

  // Mỗi mục: tên trang (tệp), đường dẫn, các bước; kết quả = toast thấy được + ảnh.
  const confirmDelete = async () => { await sleep(500); return P.confirmDanger(); };
  const scenarios = [
    ['Retail/PosTab', '/retail', true, async () => { await sleep(1500); await P.ev(`document.querySelector('button.w-full.flex.items-center.justify-between')?.click()`); }],
    ['Retail/VoucherTab', '/retail', false, async () => { await P.clickText('^Mã giảm giá$'); await sleep(1200); await P.clickText('Thêm mã giảm giá'); await sleep(700); await P.submitLast(); }],
    ['Retail/CatalogTab', '/retail', false, async () => { await P.clickText('^Danh mục sản phẩm$'); await sleep(1500); await P.clickText('Thêm sản phẩm'); await sleep(800); await P.submitLast(); }],
    ['Retail/RetailStockTab', '/retail', false, async () => { await P.clickText('^Kho bán lẻ$'); await sleep(1500); await P.ev(`[...document.querySelectorAll('button')].find((b) => /Nhập kho|Phiếu nhập|Tạo phiếu/.test(b.textContent))?.click()`); await sleep(800); await P.submitLast(); }],
    ['Accessories/GoodsReceiptTab', '/accessories', false, async () => { await P.clickText('^Nhập kho$'); await sleep(1500); await P.submitLast(); }],
    ['Accessories/StockMovementsTab', '/accessories', false, async () => { await P.clickText('^Lịch sử kho$'); await sleep(1500); await P.ev(`[...document.querySelectorAll('button')].find((b) => /Điều chỉnh/.test(b.textContent))?.click()`); await sleep(800); await P.submitLast(); }],
    ['Accessories/ProductsTab', '/accessories', true, async () => { await P.clickText('🗑'); await confirmDelete(); }],
    ['Accessories/SuppliersTab', '/accessories', true, async () => { await P.clickText('^Nhà cung cấp$'); await sleep(1500); await P.clickText('🗑'); await confirmDelete(); }],
    ['Courts/CourtsPage', '/courts', true, async () => { await P.ev(`document.querySelector('button[title="Xóa sân"]')?.click()`); await confirmDelete(); }],
    ['Customers/CustomersPage', '/customers', true, async () => { await P.clickText('Xóa'); await confirmDelete(); }],
    ['Employees/EmployeesPage', '/employees', true, async () => { await P.clickText('Xóa'); await confirmDelete(); }],
    ['Reports/OverviewTab', '/reports', true, async () => { await P.clickText('Xuất Excel'); }]
  ];

  for (const [name, route, fail, steps] of scenarios) {
    const entry = { duongDan: route, gianLoiMang: fail };
    try {
      await P.go(route, 3500);
      P.fail(fail);
      const before = P.events.length;
      await steps();
      await sleep(1500);
      entry.toast = await P.toasts();
      entry.hopThoaiGoc = P.events.slice(before).filter((e) => e.method === 'Page.javascriptDialogOpening').map((e) => e.params.message);
      await P.shot(name.replace('/', '-'));
    } catch (e) { entry.loiKichBan = String(e.message || e); }
    P.fail(false);
    log.trang[name] = entry;
  }
  log.hopThoaiGocTong = Object.values(log.trang).flatMap((t) => t.hopThoaiGoc || []);
  fs.writeFileSync(path.join(OUT, 'm3-b1-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

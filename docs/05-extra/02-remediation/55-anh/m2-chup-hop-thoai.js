// M2 (kế hoạch 55): thay confirm()/prompt() bằng hộp thoại trong trang — đi luồng THẬT trên Chrome.
// Mỗi cảnh: bấm nút → hộp thoại trong trang hiện → "Huỷ"/Escape thì dữ liệu còn nguyên → bấm đồng ý thì việc mới xảy ra.
// Đếm `Page.javascriptDialogOpening` suốt cả phiên: phải bằng 0 (không còn hộp thoại gốc của trình duyệt).
// Chạy: node m2-chup-hop-thoai.js   (backend :5000 + Vite :5174 chạy code của nhánh; DB đã seed; Node >= 22)
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const API = process.env.API || 'http://localhost:5000/api/v1';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9338;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { at: new Date().toISOString(), cac_canh: {} };
const stamp = String(Date.now()).slice(-6);

const api = async (method, url, body, token) => {
  const res = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const makeBooking = async (token) => {
  // Chọn ngẫu nhiên ngày (+9..+13) và giờ để không đụng các lịch đã có; tối đa 12 lần (giới hạn 20 lượt/10 phút/người).
  for (let i = 0; i < 12; i++) {
    const day = new Date(Date.now() + (9 + Math.floor(Math.random() * 5)) * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    const hour = 6 + Math.floor(Math.random() * 15);
    const r = await api('POST', '/bookings', { courtId: 1 + Math.floor(Math.random() * 3), bookingDate: day, startTime: `${String(hour).padStart(2, '0')}:00:00`, endTime: `${String(hour + 1).padStart(2, '0')}:00:00` }, token);
    if (r.status === 201) return r.body.data;
  }
  throw new Error('không tạo được lịch thử');
};

const attach = async (wsUrl, width = 1366, height = 900, mobile = false) => {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); } else if (d.method) events.push(d); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: code || k, windowsVirtualKeyCode: { Tab: 9, Escape: 27, Enter: 13 }[k] }); };
  return {
    send, ev, events, key,
    go: async (p, wait = 3000) => { await send('Page.navigate', { url: `${BASE}${p}` }); await sleep(wait); },
    shot: async (name) => fs.writeFileSync(path.join(OUT, `m2-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    // Hộp thoại trong trang: nội dung + vị trí tiêu điểm hiện tại.
    dialog: () => ev(`(() => { const d = document.querySelector('[role=dialog][aria-labelledby=confirm-host-title], [role=alertdialog]'); if (!d) return null;
      return { title: d.querySelector('h2')?.textContent, message: d.querySelector('p')?.textContent || null, buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()), hasInput: !!d.querySelector('input'),
        focusInside: d.contains(document.activeElement), focused: document.activeElement?.textContent?.trim() || document.activeElement?.tagName }; })()`),
    clickDialog: (label) => ev(`(() => { const d = document.querySelector('[role=dialog][aria-labelledby=confirm-host-title], [role=alertdialog]'); const b = [...d.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); b.click(); return true; })()`),
    click: (expr) => ev(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`)
  };
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-m2-'));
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
  const login = async (p, identifier, password) => {
    await p.go('/login', 2500);
    await p.ev(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      const i = document.querySelectorAll('input'); set(i[0], ${JSON.stringify(identifier)}); set(i[1], ${JSON.stringify(password)}); document.querySelector('button[type=submit], form button').click(); })()`);
    await sleep(3500);
  };
  const nativeDialogs = [];
  const all = [];
  const track = (p) => { all.push(p); return p; };

  const adminToken = (await api('POST', '/auth/login', { identifier: '0901111111', password: 'Admin@123' })).body.data.accessToken;
  const custToken = (await api('POST', '/auth/login', { identifier: '0903333333', password: 'Customer@123' })).body.data.accessToken;

  // Dọn lịch còn treo của khách demo để nút "Huỷ lịch này" đầu trang luôn là lịch của chính kịch bản.
  const mine = (await api('GET', '/bookings?limit=100', null, custToken)).body.data;
  for (const b of (Array.isArray(mine) ? mine : mine.items || []).filter((x) => ['pending', 'confirmed'].includes(x.status))) await api('DELETE', `/bookings/${b.id}`, null, custToken);

  // ===== Cảnh 1: Admin xoá sân (trang Sân) =====
  const courtName = `Sân QA M2 ${stamp}`;
  const court = (await api('POST', '/courts', { name: courtName, peakPricePerHour: 90000, offpeakPricePerHour: 60000 }, adminToken)).body.data;
  const admin = track(await newDevice());
  await login(admin, '0901111111', 'Admin@123');
  await admin.go('/courts', 3500);
  const courtExists = async () => (await api('GET', '/courts', null, adminToken)).body.data.some((c) => c.id === court.id);
  const delBtn = `[...document.querySelectorAll('div, tr, li')].filter((n) => n.textContent.includes(${JSON.stringify(courtName)}) && n.querySelector('button[title="Xóa sân"]')).pop()?.querySelector('button[title="Xóa sân"]')`;
  const s1 = { bamDuocNut: await admin.click(delBtn) };
  await sleep(600);
  s1.hopThoai = await admin.dialog();
  await admin.shot('1-xoa-san-hop-thoai');
  // Tab bị khoá trong hộp: nhấn Tab 6 lần, tiêu điểm vẫn nằm trong hộp.
  for (let i = 0; i < 6; i++) await admin.key('Tab', 'Tab');
  s1.tabKhoaTrongHop = (await admin.dialog()).focusInside;
  await admin.clickDialog('Huỷ'); await sleep(800);
  s1.sauKhiHuy = { hopThoaiConHien: !!(await admin.dialog()), sanConTonTai: await courtExists() };
  await admin.click(delBtn); await sleep(600);
  await admin.key('Escape'); await sleep(600);
  s1.sauEscape = { hopThoaiConHien: !!(await admin.dialog()), sanConTonTai: await courtExists() };
  await admin.click(delBtn); await sleep(600);
  await admin.clickDialog('Xoá'); await sleep(1500);
  s1.sauKhiDongY = { sanConTonTai: await courtExists() };
  await admin.shot('2-xoa-san-xong');
  log.cac_canh.xoaSan = s1;

  // ===== Cảnh 2: Admin xoá khách (trang Khách hàng) =====
  const phone = `09${stamp}1`.slice(0, 10);
  const cust = (await api('POST', '/customers', { fullName: `Khách QA M2 ${stamp}`, phone }, adminToken)).body?.data;
  await admin.go('/customers', 3000);
  await admin.ev(`(() => { const i = document.querySelector('input[placeholder^="Tìm theo tên"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(phone)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(2000);
  const custExists = async () => (await api('GET', `/customers?search=${phone}`, null, adminToken)).body.data.items?.length > 0 || (await api('GET', `/customers?search=${phone}`, null, adminToken)).body.data.length > 0;
  const s2 = { khachTao: !!cust, bamDuocNut: await admin.click(`[...document.querySelectorAll('button')].find((b) => /Xóa/.test(b.textContent))`) };
  await sleep(600);
  s2.hopThoai = await admin.dialog();
  await admin.shot('3-xoa-khach-hop-thoai');
  await admin.clickDialog('Huỷ'); await sleep(800);
  s2.sauKhiHuy = { khachConTonTai: await custExists() };
  await admin.click(`[...document.querySelectorAll('button')].find((b) => /Xóa/.test(b.textContent))`); await sleep(600);
  await admin.clickDialog('Xoá'); await sleep(1500);
  s2.sauKhiDongY = { khachConTonTai: await custExists() };
  log.cac_canh.xoaKhach = s2;

  // ===== Cảnh 3: Admin đổi tên khu vực trên sơ đồ sân (prompt) =====
  await admin.go('/courts/layout', 4000);
  const s3 = { themKhuVuc: await admin.click(`[...document.querySelectorAll('button')].find((b) => /Thêm khu vực/.test(b.textContent))`) };
  await sleep(800);
  s3.chonKhu = await admin.ev(`(() => { const z = document.querySelector('[data-zone], svg [class*=zone], .zone'); return !!z; })()`);
  // Khu vừa thêm thường được chọn sẵn; nếu chưa thì bấm vào khu cuối cùng.
  let rename = await admin.click(`[...document.querySelectorAll('button')].find((b) => /Đổi tên/.test(b.textContent))`);
  if (!rename) {
    await admin.ev(`(() => { const els = [...document.querySelectorAll('[class*=absolute]')].filter((e) => /Khu|Bãi|Khán|Căng/.test(e.textContent)); els[els.length - 1]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); })()`);
    await sleep(500);
    rename = await admin.click(`[...document.querySelectorAll('button')].find((b) => /Đổi tên/.test(b.textContent))`);
  }
  s3.bamDuocDoiTen = rename;
  await sleep(600);
  s3.hopThoai = await admin.dialog();
  await admin.shot('4-doi-ten-khu-vuc-hop-thoai');
  await admin.ev(`(() => { const i = document.querySelector('[role=dialog] input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Khu QA M2'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await admin.key('Enter'); await sleep(800);
  s3.sauEnter = { hopThoaiConHien: !!(await admin.dialog()), tenMoiTrenTrang: await admin.ev(`document.body.innerText.includes('Khu QA M2')` ) };
  await admin.shot('5-doi-ten-khu-vuc-xong');
  log.cac_canh.doiTenKhuVuc = s3;

  // ===== Cảnh 4: Khách huỷ lịch (laptop) =====
  const booking = await makeBooking(custToken);
  const bookingStatus = async (b) => (await api('GET', `/bookings/${b.id}`, null, custToken)).body.data.status;
  const cust1 = track(await newDevice());
  await login(cust1, '0903333333', 'Customer@123');
  await cust1.go('/my-bookings', 3500);
  const cancelBtn = `[...document.querySelectorAll('button')].find((b) => /Huỷ lịch này/.test(b.textContent))`;
  const s4 = { lichTao: booking?.id, bamDuocNut: await cust1.click(cancelBtn) };
  await sleep(600);
  s4.hopThoai = await cust1.dialog();
  await cust1.shot('6-khach-huy-lich-hop-thoai');
  await cust1.key('Escape'); await sleep(700);
  s4.sauEscape = { hopThoaiConHien: !!(await cust1.dialog()), trangThai: await bookingStatus(booking) };
  await cust1.click(cancelBtn); await sleep(600);
  await cust1.clickDialog('Huỷ lịch'); await sleep(2000);
  s4.sauKhiDongY = { trangThai: await bookingStatus(booking) };
  await cust1.shot('7-khach-huy-lich-xong');
  log.cac_canh.khachHuyLich = s4;

  // ===== Cảnh 5: Điện thoại (390 px) — khách huỷ lịch thứ hai =====
  const booking2 = await makeBooking(custToken);
  const phone2 = track(await newDevice(390, 844, true));
  await login(phone2, '0903333333', 'Customer@123');
  await phone2.go('/my-bookings', 3500);
  const s5 = { bamDuocNut: await phone2.click(cancelBtn) };
  await sleep(600);
  s5.hopThoai = await phone2.dialog();
  s5.tranNgang = await phone2.ev(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
  s5.hopThoaiTrongManHinh = await phone2.ev(`(() => { const r = document.querySelector('[role=dialog]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()`);
  await phone2.shot('8-dien-thoai-hop-thoai');
  await phone2.clickDialog('Giữ lại'); await sleep(800);
  s5.sauKhiHuyHop = { trangThai: await bookingStatus(booking2) };
  log.cac_canh.dienThoai = s5;
  await api('DELETE', `/bookings/${booking2.id}`, null, custToken);

  // Tổng: không hộp thoại gốc nào của trình duyệt xuất hiện ở bất kỳ thiết bị nào.
  log.hopThoaiGocCuaTrinhDuyet = [admin, cust1, phone2].flatMap((p) => p.events.filter((e) => e.method === 'Page.javascriptDialogOpening').map((e) => e.params.message));
  fs.writeFileSync(path.join(OUT, 'm2-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

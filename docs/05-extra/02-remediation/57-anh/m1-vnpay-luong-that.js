// M1 (kế hoạch 57): thanh toán VNPay — đi luồng THẬT trên Chrome (laptop + điện thoại), có chụp màn hình.
// Cần: backend :5000 chạy code nhánh VỚI các biến VNPAY_* (khoá GIẢ của test, xem bên dưới), Vite :5174, DB đã seed, Node >= 22.
//   VNPAY_TMN_CODE=SECTEST1  VNPAY_HASH_SECRET=KHOA-GIA-CHI-DE-TEST-VNPAY-0123456789  VNPAY_RETURN_URL=http://localhost:5174/thanh-toan/vnpay
// Chạy: node m1-vnpay-luong-that.js
// Giới hạn đã biết: khoá VNPay là khoá giả nên cổng sandbox THẬT không nhận giao dịch; ta kiểm (1) URL gửi sang cổng đúng và ký đúng,
// (2) phản hồi quay về / IPN do script TỰ KÝ bằng cùng khoá giả (mô phỏng điều VNPay sẽ gửi).
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const vnpay = require(path.join(__dirname, '../../../../backend/src/utils/vnpay'));

const OUT = __dirname;
const BASE = process.env.BASE || 'http://localhost:5174';
const API = process.env.API || 'http://localhost:5000/api/v1';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SECRET = process.env.VNPAY_HASH_SECRET || 'KHOA-GIA-CHI-DE-TEST-VNPAY-0123456789';
const TMN = process.env.VNPAY_TMN_CODE || 'SECTEST1';
const PORT = 9357;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { at: new Date().toISOString(), khoaGia: true, cac_canh: {} };

const api = async (method, url, body, token) => {
  const res = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

// Query VNPay sẽ gửi (return/IPN), ký bằng khoá giả.
const signedQuery = ({ txnRef, amountVnd, code = '00', status = '00', transactionNo = String(Date.now()) }) => {
  const q = { vnp_Amount: String(amountVnd * 100), vnp_BankCode: 'NCB', vnp_OrderInfo: 'Thanh toan', vnp_ResponseCode: code, vnp_TmnCode: TMN, vnp_TransactionNo: transactionNo, vnp_TransactionStatus: status, vnp_TxnRef: txnRef, vnp_PayDate: '20261120101010' };
  q.vnp_SecureHash = vnpay.sign(q, SECRET);
  return new URLSearchParams(q).toString();
};

const attach = async (wsUrl, width, height, mobile) => {
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result ?? d.error); pending.delete(d.id); } else if (d.method) events.push(d); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  return {
    send, ev, events,
    go: async (p, wait = 2500) => { await send('Page.navigate', { url: p.startsWith('http') ? p : `${BASE}${p}` }); await sleep(wait); },
    url: () => ev('location.href'),
    text: () => ev('document.body.innerText'),
    // innerText đã áp text-transform: uppercase của tiêu đề, nên so sánh không phân biệt hoa/thường.
    contains: async (needle) => String(await ev('document.body.innerText')).toLowerCase().includes(needle.toLowerCase()),
    shot: async (name) => fs.writeFileSync(path.join(OUT, `m1-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    click: (expr) => ev(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`),
    // URL của mọi request tài liệu (trước khi cổng chuyển hướng tiếp) — lấy URL ta gửi đi, không phải trang lỗi cuối cùng.
    navigations: () => events.filter((e) => e.method === 'Network.requestWillBeSent' && e.params.type === 'Document').map((e) => e.params.request.url)
  };
};

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-57-'));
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

  try {
    const login0 = await api('POST', '/auth/login', { identifier: '0903333333', password: 'Customer@123' });
    const token = login0.body.data.accessToken;
    const me = (await api('GET', '/auth/me', null, token)).body.data;
    const products = (await api('GET', '/public/products?branchId=1&limit=50')).body.data.products;
    const variant = products.flatMap((p) => p.variants.map((v) => ({ ...v, name: p.name, categoryName: p.category?.name }))).find((v) => v.inStock);
    log.bienThe = { id: variant.id, ten: variant.name, gia: variant.price };
    const cartJson = JSON.stringify({ branchId: 1, items: [{ variantId: variant.id, name: variant.name, categoryName: variant.categoryName, price: variant.price, branchId: 1, sku: variant.sku, color: variant.color, size: variant.size, quantity: 1 }] });
    const putCart = (p) => p.ev(`localStorage.setItem('cart_user_${me.id}', ${JSON.stringify(cartJson)})`);
    const latestOrder = async () => (await api('GET', '/my-orders?limit=1', null, token)).body.data[0];

    // ===== Laptop =====
    const lap = await newDevice(1366, 900, false);
    await login(lap, '0903333333', 'Customer@123');
    await putCart(lap);

    // Cảnh 1: thanh toán có lựa chọn VNPay; chọn và đặt hàng → bị đưa sang cổng
    await lap.go('/checkout', 3500);
    const s1 = { coLuaChonVnpay: /Thanh toán qua VNPay/.test(await lap.text()) };
    await lap.ev(`document.querySelector('input[name=paymentMethod][value=vnpay]')?.scrollIntoView({ block: 'center' })`);
    await sleep(300);
    await lap.shot('1-checkout-chon-vnpay');
    s1.chonDuoc = await lap.click(`document.querySelector('input[name=paymentMethod][value=vnpay]')`);
    await sleep(500);
    await lap.shot('2-checkout-da-chon-vnpay');
    const navBefore = lap.navigations().length;
    s1.bamDatHang = await lap.click(`document.querySelector('button[type=submit]')`);
    await sleep(6000);
    const gatewayNav = lap.navigations().slice(navBefore).find((u) => /vnpayment\.vn/.test(u));
    s1.diSangCong = Boolean(gatewayNav);
    if (gatewayNav) {
      const g = new URL(gatewayNav);
      const q = Object.fromEntries(g.searchParams);
      s1.cong = { host: g.hostname, chuKyDung: vnpay.verifySignature(q, SECRET), soTien: q.vnp_Amount, txnRef: q.vnp_TxnRef, returnUrl: q.vnp_ReturnUrl, hetHan: q.vnp_ExpireDate };
    }
    s1.trangCongSandbox = (await lap.text())?.slice(0, 200) || null; // phản hồi của cổng sandbox thật với khoá giả (chỉ để ghi nhận)
    await lap.shot('3-cong-vnpay-sandbox');
    const order1 = await latestOrder();
    s1.don = { id: order1.id, paymentMethod: order1.paymentMethod, provider: order1.invoice?.payment?.provider, gatewayPayable: order1.gatewayPayable, qrCodeUrl: order1.qrCodeUrl, status: order1.status };
    log.cac_canh.datHangVaChuyenSangCong = s1;

    // Cảnh 2: trang đơn có nút "Thanh toán qua VNPay", KHÔNG có QR; bấm nút → sang cổng lần nữa
    await lap.go(`/orders/${order1.id}`, 3500);
    const t2 = await lap.text();
    const s2 = { coNutVnpay: await lap.ev(`!!document.querySelector('[data-testid=vnpay-pay]')`), khongCoQrVietQr: !t2.toLowerCase().includes('quét mã để thanh toán'), phuongThuc: /💳 VNPay/.test(t2), conLaiDemNguoc: /Còn \d\d:\d\d/.test(t2) };
    await lap.shot('4-don-co-nut-vnpay');
    const nav2 = lap.navigations().length;
    await lap.click(`document.querySelector('[data-testid=vnpay-pay]')`);
    await sleep(5000);
    const again = lap.navigations().slice(nav2).find((u) => /vnpayment\.vn/.test(u));
    s2.bamNutLanHai = { diSangCong: Boolean(again), txnRefMoi: again ? new URL(again).searchParams.get('vnp_TxnRef') !== s1.cong?.txnRef : null };
    log.cac_canh.trangDon = s2;

    // Cảnh 3: khách bấm "huỷ" ở cổng (mã 24) → trang quay về báo chưa thành công, đơn vẫn mở
    const txnRef = vnpay.buildTxnRef(order1.invoice.invoiceNo);
    const amountVnd = Math.round(Number(order1.invoice.totalAmount));
    await lap.go(`/thanh-toan/vnpay?${signedQuery({ txnRef, amountVnd, code: '24', status: '02' })}`, 3000);
    const s3 = { trang: await lap.contains('Thanh toán chưa thành công'), lyDo: await lap.contains('Bạn đã huỷ giao dịch'), donVanMo: (await latestOrder()).status === 'open' };
    await lap.shot('5-quay-ve-that-bai');
    log.cac_canh.quayVeThatBai = s3;

    // Cảnh 4: cổng báo thành công nhưng IPN chưa tới → "Đang xác nhận"; IPN tới → trang tự chuyển "Thanh toán thành công"
    const okQuery = signedQuery({ txnRef, amountVnd, transactionNo: String(Date.now()) });
    await lap.go(`/thanh-toan/vnpay?${okQuery}`, 2500);
    const s4 = { dangXacNhan: await lap.contains('Đang xác nhận thanh toán'), donChuaPaid: (await latestOrder()).status === 'open' };
    await lap.shot('6-quay-ve-dang-xac-nhan');
    const ipnRes = await (await fetch(`${API}/payments/vnpay/ipn?${okQuery}`)).json();
    s4.ipn = ipnRes;
    await sleep(4500); // trang hỏi lại mỗi 3 giây
    s4.trangSauIpn = await lap.contains('Thanh toán thành công');
    s4.donPaid = (await latestOrder()).status === 'paid';
    await lap.shot('7-quay-ve-thanh-cong');
    s4.ipnGuiLai = (await (await fetch(`${API}/payments/vnpay/ipn?${okQuery}`)).json()).RspCode; // 02 = đã xác nhận
    log.cac_canh.quayVeThanhCong = s4;

    // Cảnh 5: trang đơn sau khi trả: không còn nút thanh toán, hiện "Đã thanh toán"
    await lap.go(`/orders/${order1.id}`, 3500);
    const t5 = await lap.text();
    log.cac_canh.donSauKhiTra = { khongConNut: !(await lap.ev(`!!document.querySelector('[data-testid=vnpay-pay]')`)), daThanhToan: t5.toLowerCase().includes('đã thanh toán') };
    await lap.shot('8-don-da-thanh-toan');

    // Cảnh 6: URL quay về bị sửa (đổi số tiền) → không xác minh được, không lộ đơn
    const tampered = signedQuery({ txnRef, amountVnd, transactionNo: '1' }).replace(/vnp_Amount=\d+/, 'vnp_Amount=100');
    await lap.go(`/thanh-toan/vnpay?${tampered}`, 3000);
    log.cac_canh.urlBiSua = { khongXacMinh: await lap.contains('Không xác minh được kết quả'), khongCoNutXemDon: !(await lap.contains('Xem đơn hàng')) };
    await lap.shot('9-quay-ve-bi-sua');

    // ===== Điện thoại =====
    await putCart(lap);
    const ph = await newDevice(390, 844, true);
    await login(ph, '0903333333', 'Customer@123');
    await putCart(ph);
    await ph.go('/checkout', 3500);
    await ph.click(`document.querySelector('input[name=paymentMethod][value=vnpay]')`);
    await sleep(400);
    await ph.ev(`document.querySelector('input[name=paymentMethod][value=vnpay]').scrollIntoView({block:'center'})`);
    await sleep(300);
    await ph.shot('10-dien-thoai-checkout');
    await ph.ev(`localStorage.setItem('cart_user_${me.id}', ${JSON.stringify(JSON.stringify({ branchId: null, items: [] }))})`);
    // Đơn thứ hai đặt bằng API để xem trang đơn trên điện thoại
    const placed = await api('POST', '/my-orders', { branchId: 1, items: [{ variantId: variant.id, quantity: 1 }], contactName: me.fullName, contactPhone: me.phone, paymentMethod: 'vnpay' }, token);
    await ph.go(`/orders/${placed.body.data.id}`, 3500);
    await ph.shot('11-dien-thoai-don');
    log.cac_canh.dienThoai = { donThu2: placed.body.data.id, coNutVnpay: await ph.ev(`!!document.querySelector('[data-testid=vnpay-pay]')`), khongTraoNgang: await ph.ev(`document.documentElement.scrollWidth <= window.innerWidth`) };
    // Dọn: huỷ đơn thứ hai (hàng trả về kệ)
    await api('POST', `/my-orders/${placed.body.data.id}/cancel`, null, token);
  } finally {
    chrome.kill();
  }
  fs.writeFileSync(path.join(OUT, 'm1-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

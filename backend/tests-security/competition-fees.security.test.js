// Kế hoạch 59, D2 — lệ phí đăng ký thi đấu thu online trên app thật + MỘT competition-service GIẢ (máy chủ HTTP trong test, ghi lại mọi
// lời gọi và token): cổng lập hoá đơn + URL VNPay khi service trả giữ chỗ, IPN đánh dấu đã trả và xác nhận chỗ (idempotent), tiền về mà
// không xác nhận được chỗ (đối soát thủ công), service tạm ngưng rồi quét thử lại, quá hạn + ân hạn IPN trễ, khách rút, quyền và cách ly.
// Khoá VNPay và khoá ký ES256 ở đây đều là khoá GIẢ của test.
const crypto = require('crypto');
const http = require('http');
const jwt = require('jsonwebtoken');

process.env.VNPAY_TMN_CODE = 'SECTEST1';
process.env.VNPAY_HASH_SECRET = 'KHOA-GIA-CHI-DE-TEST-VNPAY-0123456789';
process.env.VNPAY_RETURN_URL = 'https://shop.test/thanh-toan/vnpay';

const calls = [];
const behavior = new Map(); // holdId → 'no_seat' | 'down' | 'released' | 'late'
let nextHold = null;
let fakeServer;

const startFakeService = () => new Promise((resolve) => {
  fakeServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      const claims = jwt.decode(token) || {};
      calls.push({ method: req.method, url: req.url, scope: claims.scope, org: claims.org, sub: claims.sub, key: req.headers['idempotency-key'] });
      const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      let m = /^\/v1\/holds\/([^/]+)\/confirm$/.exec(req.url);
      if (m && req.method === 'POST') {
        const mode = behavior.get(m[1]);
        if (mode === 'down') return send(503, { success: false, message: 'tạm ngưng', code: 'UNAVAILABLE' });
        if (mode === 'no_seat') return send(409, { success: false, data: null, message: 'hết chỗ', code: 'HOLD_NO_SEAT' });
        if (mode === 'released') return send(409, { success: false, data: null, message: 'đã nhả', code: 'HOLD_RELEASED' });
        return send(200, { success: true, data: { hold: { id: m[1], status: 'confirmed' }, outcome: mode === 'late' ? 'late_confirmed' : 'confirmed' }, message: 'ok', errors: null });
      }
      m = /^\/v1\/holds\/([^/]+)\/release$/.exec(req.url);
      if (m && req.method === 'POST') return send(200, { success: true, data: { hold: { id: m[1], status: 'released' } }, message: 'ok', errors: null });
      m = /^\/v1\/me\/(tournaments|sessions)\/([^/]+)\/(entries|signup)$/.exec(req.url);
      if (m && req.method === 'POST') {
        return send(201, { success: true, data: { id: m[2], name: 'Giải thử lệ phí', organizerRef: 'bd:branch:1', entryFee: 50000, myHold: nextHold }, message: 'Đã đăng ký', errors: null });
      }
      if (m && req.method === 'DELETE') return send(200, { success: true, data: { id: m[2], myHold: null }, message: 'Đã rút', errors: null });
      return send(404, { success: false, message: 'không có', code: 'NOT_FOUND' });
    });
  });
  fakeServer.listen(0, '127.0.0.1', () => resolve(fakeServer.address().port));
});

// Cấu hình tích hợp thi đấu phải có TRƯỚC khi nạp app (server.js đọc env lúc khởi động).
const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
process.env.COMPETITION_SIGNING_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' });
process.env.COMPETITION_KEY_ID = 'sec-test-key';
process.env.COMPETITION_EVENT_SECRET = 'event-secret-for-tests-0123456789abcdef';
process.env.COMPETITION_WEBHOOK_SECRET = 'webhook-secret-for-tests-0123456789abcd';

let helpers;
let models;
let vnpay;
let feeService;
let buyer;
let other;

const SECRET = process.env.VNPAY_HASH_SECRET;
const AUTH = (u) => `Bearer ${helpers.tokenFor(u)}`;
const uuid = () => crypto.randomUUID();

const signed = ({ txnRef, amountVnd, code = '00', status = '00', transactionNo = `T${Date.now()}${Math.floor(Math.random() * 1e6)}` }) => {
  const q = {
    vnp_Amount: String(amountVnd * 100), vnp_BankCode: 'NCB', vnp_OrderInfo: 'Thanh toan', vnp_ResponseCode: code,
    vnp_TmnCode: process.env.VNPAY_TMN_CODE, vnp_TransactionNo: transactionNo, vnp_TransactionStatus: status, vnp_TxnRef: txnRef, vnp_PayDate: '20261121101010'
  };
  return { ...q, vnp_SecureHash: vnpay.sign(q, SECRET), vnp_SecureHashType: 'HmacSHA512' };
};
const txnRefOf = (paymentUrl) => new URL(paymentUrl).searchParams.get('vnp_TxnRef');
const ipn = (query) => helpers.api().get('/api/v1/payments/vnpay/ipn').query(query);
const confirmCalls = (holdId) => calls.filter((c) => c.url === `/v1/holds/${holdId}/confirm`);

const holdFor = (over = {}) => ({ id: uuid(), seats: 1, amount: 50000, expiresAt: new Date(Date.now() + 15 * 60000).toISOString(), isOwner: true, ...over });

// Đăng ký qua cổng như khách thật; trả response.
const register = async (who, { hold, kind = 'tournaments', targetId = uuid() } = {}) => {
  nextHold = hold;
  const path = kind === 'tournaments' ? `entries` : 'signup';
  return helpers.api().post(`/api/v1/competition/me/${kind}/${targetId}/${path}`).set('Authorization', AUTH(who)).set('Idempotency-Key', uuid()).send({});
};
const feeRow = (holdId) => models.CompetitionFeePayment.findOne({ where: { holdId } });
const pay = async (res, over = {}) => ipn(signed({ txnRef: txnRefOf(res.body.data.payment.paymentUrl), amountVnd: res.body.data.payment.amount, ...over }));

beforeAll(async () => {
  const port = await startFakeService();
  process.env.COMPETITION_SERVICE_URL = `http://127.0.0.1:${port}`;
  require('./env');
  helpers = require('./helpers');
  models = require('../src/models');
  vnpay = require('../src/utils/vnpay');
  feeService = require('../src/integrations/competition/feeInstance').getFeeService();
  buyer = await helpers.registerCustomer(`09${String(Date.now()).slice(-8)}`);
  other = await helpers.registerCustomer(`09${String(Date.now() + 9).slice(-8)}`);
});
afterAll(async () => {
  await new Promise((resolve) => fakeServer.close(resolve));
  await helpers.sequelize.close();
});
beforeEach(() => { calls.length = 0; });

describe('đăng ký giải có phí qua cổng', () => {
  test('service trả giữ chỗ → hoá đơn + giao dịch VNPay + bản ghi phí; URL ký đúng, số tiền ×100, hạn = hạn giữ chỗ', async () => {
    const hold = holdFor();
    const res = await register(buyer, { hold });
    expect(res.status).toBe(201);
    const p = res.body.data.payment;
    expect(p).toMatchObject({ status: 'pending', amount: 50000, kind: 'tournament', seats: 1 });
    const url = new URL(p.paymentUrl);
    const q = Object.fromEntries(url.searchParams);
    expect(url.hostname).toBe('sandbox.vnpayment.vn');
    expect(vnpay.verifySignature(q, SECRET)).toBe(true);
    expect(q.vnp_Amount).toBe('5000000');
    expect(q.vnp_ExpireDate).toMatch(/^\d{14}$/);

    const fee = await feeRow(hold.id);
    expect(fee).toMatchObject({ status: 'pending', amount: 50000, branchId: 1 });
    const invoice = await models.Invoice.findByPk(fee.invoiceId);
    const payment = await models.Payment.findOne({ where: { invoiceId: invoice.id } });
    expect([invoice.status, Number(invoice.totalAmount), payment.status, payment.provider, payment.method]).toEqual(['issued', 50000, 'pending', 'vnpay', 'transfer']);
    expect(q.vnp_TxnRef.startsWith(`${invoice.invoiceNo}-`)).toBe(true);
    expect(await models.InvoiceLine.count({ where: { invoiceId: invoice.id } })).toBe(1);
  });

  test('gọi lại với cùng giữ chỗ (bấm hai lần / phản hồi phát lại) → cùng bản ghi, không lập thêm hoá đơn', async () => {
    const hold = holdFor();
    const targetId = uuid();
    const a = await register(buyer, { hold, targetId });
    const b = await register(buyer, { hold, targetId });
    expect(b.body.data.payment.id).toBe(a.body.data.payment.id);
    expect(await models.CompetitionFeePayment.count({ where: { holdId: hold.id } })).toBe(1);
  });

  test('giữ chỗ của người khác (đồng đội, isOwner=false) hoặc không có giữ chỗ → không lập hoá đơn, phản hồi giữ nguyên', async () => {
    const before = await models.CompetitionFeePayment.count();
    const partner = await register(buyer, { hold: holdFor({ isOwner: false }) });
    expect(partner.status).toBe(201);
    expect(partner.body.data.payment).toBeUndefined();
    const free = await register(buyer, { hold: null });
    expect(free.status).toBe(201);
    expect(free.body.data.payment).toBeUndefined();
    expect(await models.CompetitionFeePayment.count()).toBe(before);
  });

  test('buổi giao lưu cũng đi cùng đường (kind = session)', async () => {
    const res = await register(buyer, { hold: holdFor(), kind: 'sessions' });
    expect(res.body.data.payment.kind).toBe('session');
  });

  test('VNPay chưa cấu hình → 400 và giữ chỗ được nhả (khách không bị giữ chỗ mà không có cách trả)', async () => {
    const saved = process.env.VNPAY_HASH_SECRET;
    delete process.env.VNPAY_HASH_SECRET;
    const hold = holdFor();
    try {
      const res = await register(buyer, { hold });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('PAYMENT_UNAVAILABLE');
    } finally { process.env.VNPAY_HASH_SECRET = saved; }
    expect(calls.some((c) => c.url === `/v1/holds/${hold.id}/release`)).toBe(true);
    expect(await feeRow(hold.id)).toBeNull();
  });

  test('GET /competition/status báo paymentsEnabled theo cấu hình VNPay (giao diện dùng để khoá nút trả khi cổng tắt)', async () => {
    const on = await helpers.api().get('/api/v1/competition/status');
    expect(on.body.data.paymentsEnabled).toBe(true);
    const saved = process.env.VNPAY_HASH_SECRET;
    delete process.env.VNPAY_HASH_SECRET;
    try {
      const off = await helpers.api().get('/api/v1/competition/status');
      expect(off.body.data.paymentsEnabled).toBe(false);
    } finally { process.env.VNPAY_HASH_SECRET = saved; }
  });

  test('người chưa đăng nhập không đi được; lời gọi ra service dùng scope hold:manage chứ không phải scope khách', async () => {
    const res = await helpers.api().post(`/api/v1/competition/me/tournaments/${uuid()}/entries`).send({});
    expect(res.status).toBe(401);
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    await pay(reg);
    const c = confirmCalls(hold.id);
    expect(c).toHaveLength(1);
    expect(c[0].scope).toBe('hold:manage');
    expect(c[0].sub).toBe('bd:core');
    expect(c[0].key).toBe(`fee-confirm-${(await feeRow(hold.id)).id}`);
  });
});

describe('IPN → đã trả → xác nhận chỗ', () => {
  test('trả đủ → fee confirmed, hoá đơn paid, giao dịch paid; IPN lặp → 02 và KHÔNG gọi xác nhận lần nữa', async () => {
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    const q = signed({ txnRef: txnRefOf(reg.body.data.payment.paymentUrl), amountVnd: 50000 });
    const first = await ipn(q);
    expect(first.body).toMatchObject({ RspCode: '00' });
    const fee = await feeRow(hold.id);
    expect(fee.status).toBe('confirmed');
    expect(fee.confirmedAt).toBeTruthy();
    expect((await models.Invoice.findByPk(fee.invoiceId)).status).toBe('paid');
    expect((await models.Payment.findOne({ where: { invoiceId: fee.invoiceId } })).status).toBe('paid');
    const again = await ipn(q);
    expect(again.body.RspCode).toBe('02');
    expect(confirmCalls(hold.id)).toHaveLength(1);
  });

  test('sai số tiền → 04, bản ghi vẫn pending, không gọi service', async () => {
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    const res = await ipn(signed({ txnRef: txnRefOf(reg.body.data.payment.paymentUrl), amountVnd: 1000 }));
    expect(res.body.RspCode).toBe('04');
    expect((await feeRow(hold.id)).status).toBe('pending');
    expect(confirmCalls(hold.id)).toHaveLength(0);
  });

  test('cổng báo thất bại (khách huỷ ở VNPay) → vẫn pending, khách còn thanh toán lại được', async () => {
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    await pay(reg, { code: '24', status: '02' });
    expect((await feeRow(hold.id)).status).toBe('pending');
    const again = await helpers.api().post(`/api/v1/competition-fees/${reg.body.data.payment.id}/vnpay-url`).set('Authorization', AUTH(buyer));
    expect(again.status).toBe(200);
    expect(txnRefOf(again.body.data.paymentUrl)).not.toBe(txnRefOf(reg.body.data.payment.paymentUrl));
  });

  test('trả sau hạn giữ chỗ nhưng trong ân hạn → service xác nhận trễ, fee confirmed', async () => {
    const hold = holdFor();
    behavior.set(hold.id, 'late');
    const reg = await register(buyer, { hold });
    await models.CompetitionFeePayment.update({ expiresAt: new Date(Date.now() - 30 * 1000) }, { where: { holdId: hold.id } });
    expect((await pay(reg)).body.RspCode).toBe('00');
    expect((await feeRow(hold.id)).status).toBe('confirmed');
  });
});

describe('tiền về nhưng không xác nhận được chỗ → đối soát thủ công', () => {
  test('HOLD_NO_SEAT → paid_unconfirmed + nhật ký kiểm toán; quầy cùng chi nhánh thấy, chi nhánh khác không; quản lý đóng bằng hoàn tiền thủ công', async () => {
    const hold = holdFor();
    behavior.set(hold.id, 'no_seat');
    const reg = await register(buyer, { hold });
    expect((await pay(reg)).body.RspCode).toBe('00'); // tiền đã nhận hợp lệ
    const fee = await feeRow(hold.id);
    expect(fee.status).toBe('paid_unconfirmed');
    expect(fee.lastError).toBe('HOLD_NO_SEAT');
    expect((await models.Payment.findOne({ where: { invoiceId: fee.invoiceId } })).status).toBe('paid');
    expect(await models.ActivityLog.count({ where: { action: 'competition_fee.paid_unconfirmed', targetId: fee.id } })).toBe(1);

    const mine = await helpers.api().get('/api/v1/competition-fees/reconciliation').set('Authorization', helpers.bearer('employeeCn1'));
    expect(mine.status).toBe(200);
    const row = mine.body.data.find((x) => x.id === fee.id);
    expect(row).toMatchObject({ status: 'paid_unconfirmed', amount: 50000, lastError: 'HOLD_NO_SEAT' });
    expect(row.customerName).toContain('SecTest');
    const otherBranch = await helpers.api().get('/api/v1/competition-fees/reconciliation').set('Authorization', helpers.bearer('employeeCn2'));
    expect(otherBranch.body.data.some((x) => x.id === fee.id)).toBe(false);

    // nhân viên thường không đóng được; khách không vào được danh sách.
    expect((await helpers.api().post(`/api/v1/competition-fees/${fee.id}/resolve-refunded`).set('Authorization', helpers.bearer('employeeCn1')).send({})).status).toBe(403);
    expect((await helpers.api().get('/api/v1/competition-fees/reconciliation').set('Authorization', AUTH(buyer))).status).toBe(403);
    // quản lý chi nhánh khác không đụng được khoản của chi nhánh 1.
    expect((await helpers.api().post(`/api/v1/competition-fees/${fee.id}/resolve-refunded`).set('Authorization', helpers.bearer('managerCn2')).send({})).status).toBe(404);

    const done = await helpers.api().post(`/api/v1/competition-fees/${fee.id}/resolve-refunded`).set('Authorization', helpers.bearer('admin')).send({ note: 'Hoàn tiền mặt tại quầy' });
    expect(done.status).toBe(200);
    const after = await feeRow(hold.id);
    expect(after.status).toBe('cancelled');
    expect((await models.Payment.findOne({ where: { invoiceId: fee.invoiceId } })).status).toBe('refunded');
    expect((await models.Invoice.findByPk(fee.invoiceId)).status).toBe('void');
    expect((await helpers.api().post(`/api/v1/competition-fees/${fee.id}/resolve-refunded`).set('Authorization', helpers.bearer('admin')).send({})).status).toBe(409);
  });

  test('giữ chỗ đã bị nhả (HOLD_RELEASED) cũng thành paid_unconfirmed, không thử lại vô ích', async () => {
    const hold = holdFor();
    behavior.set(hold.id, 'released');
    const reg = await register(buyer, { hold });
    await pay(reg);
    expect((await feeRow(hold.id)).status).toBe('paid_unconfirmed');
    expect(confirmCalls(hold.id)).toHaveLength(1);
  });

  test('service tạm ngưng khi xác nhận → giữ trạng thái paid (tiền không mất), tác vụ quét thử lại đến khi xong', async () => {
    const hold = holdFor();
    behavior.set(hold.id, 'down');
    const reg = await register(buyer, { hold });
    expect((await pay(reg)).body.RspCode).toBe('00');
    let fee = await feeRow(hold.id);
    expect(fee.status).toBe('paid');
    expect(fee.confirmAttempts).toBe(1);
    await feeService.sweep();
    fee = await feeRow(hold.id);
    expect([fee.status, fee.confirmAttempts]).toEqual(['paid', 2]);
    behavior.delete(hold.id);
    await feeService.sweep();
    fee = await feeRow(hold.id);
    expect(fee.status).toBe('confirmed');
    await feeService.sweep();
    expect(confirmCalls(hold.id).filter((c) => c)).toHaveLength(3); // không gọi lại sau khi đã xác nhận
  });
});

describe('hết hạn và khách rút', () => {
  test('quét: chưa quá ân hạn thì giữ; quá ân hạn → expired, giao dịch cancelled, hoá đơn void', async () => {
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    await models.CompetitionFeePayment.update({ expiresAt: new Date(Date.now() - 60 * 1000) }, { where: { holdId: hold.id } });
    await feeService.sweep();
    expect((await feeRow(hold.id)).status).toBe('pending'); // trong ân hạn
    await models.CompetitionFeePayment.update({ expiresAt: new Date(Date.now() - 10 * 60 * 1000) }, { where: { holdId: hold.id } });
    const out = await feeService.sweep();
    expect(out.expired).toBeGreaterThanOrEqual(1);
    const fee = await feeRow(hold.id);
    expect(fee.status).toBe('expired');
    expect((await models.Payment.findOne({ where: { invoiceId: fee.invoiceId } })).status).toBe('cancelled');
    expect((await models.Invoice.findByPk(fee.invoiceId)).status).toBe('void');

    // IPN tới quá muộn: bị từ chối + có nhật ký để quầy đối soát (đường sẵn có của processWebhook).
    const late = await pay(reg);
    expect(late.body.RspCode).not.toBe('00');
    expect(await models.ActivityLog.count({ where: { action: 'payment.webhook_rejected', targetType: 'payment' } })).toBeGreaterThan(0);
    expect((await feeRow(hold.id)).status).toBe('expired');
    expect(confirmCalls(hold.id)).toHaveLength(0);
    // và không còn lấy được URL thanh toán mới.
    const again = await helpers.api().post(`/api/v1/competition-fees/${fee.id}/vnpay-url`).set('Authorization', AUTH(buyer));
    expect(again.status).toBe(409);
  });

  test('khách rút qua cổng khi mới giữ chỗ → fee cancelled, giao dịch cancelled, không trả được nữa', async () => {
    const hold = holdFor();
    const targetId = uuid();
    const reg = await register(buyer, { hold, targetId });
    const del = await helpers.api().delete(`/api/v1/competition/me/tournaments/${targetId}/entries`).set('Authorization', AUTH(buyer));
    expect(del.status).toBe(200);
    const fee = await feeRow(hold.id);
    expect(fee.status).toBe('cancelled');
    expect((await models.Payment.findOne({ where: { invoiceId: fee.invoiceId } })).status).toBe('cancelled');
    expect((await pay(reg)).body.RspCode).not.toBe('00');
  });

  test('khách khác rút cùng giải không đụng khoản của mình', async () => {
    const hold = holdFor();
    const targetId = uuid();
    await register(buyer, { hold, targetId });
    await helpers.api().delete(`/api/v1/competition/me/tournaments/${targetId}/entries`).set('Authorization', AUTH(other));
    expect((await feeRow(hold.id)).status).toBe('pending');
  });
});

describe('quyền xem / trả khoản của mình', () => {
  test('chủ thấy khoản của mình; khách khác 404; nhân viên 403; chưa đăng nhập 401', async () => {
    const reg = await register(buyer, { hold: holdFor() });
    const id = reg.body.data.payment.id;
    const own = await helpers.api().get(`/api/v1/competition-fees/${id}`).set('Authorization', AUTH(buyer));
    expect(own.status).toBe(200);
    expect(own.body.data).toMatchObject({ id, status: 'pending', amount: 50000 });
    expect(Object.keys(own.body.data).sort()).toEqual(['amount', 'expiresAt', 'id', 'kind', 'seats', 'status', 'targetId', 'targetName']);
    expect((await helpers.api().get(`/api/v1/competition-fees/${id}`).set('Authorization', AUTH(other))).status).toBe(404);
    expect((await helpers.api().post(`/api/v1/competition-fees/${id}/vnpay-url`).set('Authorization', AUTH(other))).status).toBe(404);
    expect((await helpers.api().get(`/api/v1/competition-fees/${id}`).set('Authorization', helpers.bearer('employeeCn1'))).status).toBe(403);
    expect((await helpers.api().get(`/api/v1/competition-fees/${id}`)).status).toBe(401);
    expect((await helpers.api().get('/api/v1/competition-fees/abc').set('Authorization', AUTH(buyer))).status).toBe(400);
  });

  test('trang quay về của VNPay báo kèm competitionFeeId để giao diện biết đây là lệ phí thi đấu', async () => {
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    const q = signed({ txnRef: txnRefOf(reg.body.data.payment.paymentUrl), amountVnd: 50000 });
    await ipn(q);
    const ret = await helpers.api().get('/api/v1/payments/vnpay/return').query(q);
    expect(ret.status).toBe(200);
    expect(ret.body.data).toMatchObject({ valid: true, paid: true, competitionFeeId: reg.body.data.payment.id, competitionFeeStatus: 'confirmed' });
  });
  test('GET /competition-fees/mine chỉ liệt kê khoản của chính mình, lọc theo giải', async () => {
    const reg = await register(buyer, { hold: holdFor() });
    const id = reg.body.data.payment.id;
    const mine = await helpers.api().get('/api/v1/competition-fees/mine').query({ kind: 'tournament' }).set('Authorization', AUTH(buyer));
    expect(mine.status).toBe(200);
    expect(mine.body.data.map((f) => f.id)).toContain(id);
    const theirs = await helpers.api().get('/api/v1/competition-fees/mine').set('Authorization', AUTH(other));
    expect(theirs.body.data.map((f) => f.id)).not.toContain(id);
    const none = await helpers.api().get('/api/v1/competition-fees/mine').query({ kind: 'tournament', targetId: 'khong-co' }).set('Authorization', AUTH(buyer));
    expect(none.body.data).toEqual([]);
    expect((await helpers.api().get('/api/v1/competition-fees/mine').query({ kind: 'xxx' }).set('Authorization', AUTH(buyer))).status).toBe(400);
    expect((await helpers.api().get('/api/v1/competition-fees/mine').set('Authorization', helpers.bearer('employeeCn1'))).status).toBe(403);
    expect((await helpers.api().get('/api/v1/competition-fees/mine')).status).toBe(401);
  });
});

describe('báo cáo nguồn doanh thu (kế hoạch 61)', () => {
  const ReportService = () => require('../src/services/ReportService');
  const feeRevenue = async () => {
    const { breakdown } = await ReportService().getRevenueBreakdown({ branchId: 1, period: 'yearly' });
    return breakdown.filter((r) => r.source === 'competition_fee').reduce((s, r) => s + Number(r.amount), 0);
  };
  test('lệ phí chỉ vào nguồn "competition_fee" khi đã trả; chờ trả, hết hạn, đã hoàn thì không tính', async () => {
    const base = await feeRevenue();
    const hold = holdFor();
    const reg = await register(buyer, { hold });
    expect(await feeRevenue()).toBe(base); // chưa trả: hoá đơn issued
    expect((await pay(reg)).body.RspCode).toBe('00');
    expect(await feeRevenue()).toBe(base + 50000);

    const refundHold = holdFor();
    behavior.set(refundHold.id, 'no_seat');
    const reg2 = await register(buyer, { hold: refundHold });
    await pay(reg2);
    expect(await feeRevenue()).toBe(base + 100000); // tiền đã về dù chưa giữ được chỗ
    const fee2 = await feeRow(refundHold.id);
    await helpers.api().post(`/api/v1/competition-fees/${fee2.id}/resolve-refunded`).set('Authorization', helpers.bearer('admin')).send({});
    expect(await feeRevenue()).toBe(base + 50000); // hoàn tiền → hoá đơn void → rút khỏi doanh thu

  });
});

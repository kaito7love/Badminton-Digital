// Kế hoạch 57, M1 — thanh toán VNPay trên app thật: đặt đơn bằng cổng, lấy URL, IPN (chữ ký, số tiền, lặp, đơn đã huỷ),
// trang quay về, và quyền (đơn của người khác, nhân viên, chưa đăng nhập). Khoá VNPay ở đây là khoá GIẢ của test.
process.env.VNPAY_TMN_CODE = 'SECTEST1';
process.env.VNPAY_HASH_SECRET = 'KHOA-GIA-CHI-DE-TEST-VNPAY-0123456789';
process.env.VNPAY_RETURN_URL = 'https://shop.test/thanh-toan/vnpay';

const { api, bearer, sequelize, registerCustomer, tokenFor } = require('./helpers');
const { Invoice, Payment, SalesOrder, ProductVariant, Product, ActivityLog } = require('../src/models');
const vnpay = require('../src/utils/vnpay');
const InventoryService = require('../src/services/InventoryService');

afterAll(async () => { await sequelize.close(); });

const SECRET = process.env.VNPAY_HASH_SECRET;
const AUTH = (u) => `Bearer ${tokenFor(u)}`;

// Dựng một query IPN/return đã ký, đúng như VNPay gửi. `override` ghi đè trường TRƯỚC khi ký (kẻ gian không ký được).
const signed = ({ txnRef, amountVnd, code = '00', status = '00', transactionNo = String(Date.now()), tmnCode = process.env.VNPAY_TMN_CODE, ...extra }) => {
  const q = {
    vnp_Amount: String(amountVnd * 100), vnp_BankCode: 'NCB', vnp_OrderInfo: 'Thanh toan', vnp_ResponseCode: code,
    vnp_TmnCode: tmnCode, vnp_TransactionNo: transactionNo, vnp_TransactionStatus: status, vnp_TxnRef: txnRef, vnp_PayDate: '20261120101010', ...extra
  };
  return { ...q, vnp_SecureHash: vnpay.sign(q, SECRET), vnp_SecureHashType: 'HmacSHA512' };
};
const ipn = (query) => api().get('/api/v1/payments/vnpay/ipn').query(query);

let buyer;
let other;
let variantId;

const placeOrder = async (who, paymentMethod = 'vnpay') => {
  const res = await api().post('/api/v1/my-orders').set('Authorization', AUTH(who)).send({
    branchId: 1, items: [{ variantId, quantity: 1 }], contactName: 'Khách thử', contactPhone: who.phone, paymentMethod
  });
  // Lỗi đặt đơn phải hiện nguyên văn (hết hàng, giới hạn…) thay vì làm test sau gãy khó hiểu.
  if (paymentMethod !== 'momo' && res.status !== 201 && !(paymentMethod === 'vnpay' && res.status === 400 && /VNPay chưa được bật/.test(res.body.message || ''))) {
    throw new Error(`placeOrder(${paymentMethod}) ${res.status}: ${res.body.message}`);
  }
  return res;
};

beforeAll(async () => {
  buyer = await registerCustomer(`09${String(Date.now()).slice(-8)}`);
  other = await registerCustomer(`09${String(Date.now() + 7).slice(-8)}`);
  // Mỗi lần chạy tiêu hết vài đơn đã trả (không huỷ được) nên tồn kho DB thử cạn dần: nhập thêm 30 cái bằng chính
  // InventoryService (phiếu điều chỉnh), để test không phụ thuộc số tồn còn lại của lần chạy trước.
  const variant = await ProductVariant.findOne({ include: [{ model: Product, as: 'product', where: { isActive: true, productType: 'retail' } }], order: [['id', 'ASC']] });
  if (!variant) throw new Error('DB thử không có biến thể bán lẻ nào');
  variantId = variant.id;
  const transaction = await sequelize.transaction();
  try {
    await InventoryService.postMovement({ branchId: 1, productVariantId: variantId, type: 'adjustment_in', quantity: 30, note: 'test VNPay', transaction });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
});

describe('đặt đơn bằng VNPay', () => {
  test('đơn lưu là transfer + provider vnpay, không có QR VietQR, gatewayPayable = vnpay', async () => {
    const res = await placeOrder(buyer);
    expect(res.status).toBe(201);
    const order = res.body.data;
    expect(order.paymentMethod).toBe('transfer');
    expect(order.invoice.payment.provider).toBe('vnpay');
    expect(order.qrCodeUrl).toBeNull();
    expect(order.gatewayPayable).toBe('vnpay');
    expect(order.paymentDeadlineAt).toBeTruthy();
  });

  test('VNPay chưa cấu hình → đặt bằng vnpay bị 400; cash vẫn đặt được', async () => {
    const saved = process.env.VNPAY_HASH_SECRET;
    delete process.env.VNPAY_HASH_SECRET;
    try {
      expect((await placeOrder(buyer)).status).toBe(400);
      expect((await api().get('/api/v1/public/branches')).body.data[0].vnpayEnabled).toBe(false);
    } finally { process.env.VNPAY_HASH_SECRET = saved; }
    expect((await api().get('/api/v1/public/branches')).body.data[0].vnpayEnabled).toBe(true);
  });

  test('paymentMethod lạ bị 400', async () => {
    expect((await placeOrder(buyer, 'momo')).status).toBe(400);
  });
});

describe('POST /my-orders/:id/vnpay-url', () => {
  let order;
  beforeAll(async () => { order = (await placeOrder(buyer)).body.data; });

  test('chưa đăng nhập 401; nhân viên 403; khách khác 404 (không lộ đơn)', async () => {
    expect((await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`)).status).toBe(401);
    expect((await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', bearer('employeeCn1'))).status).toBe(403);
    expect((await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', AUTH(other))).status).toBe(404);
  });

  test('chủ đơn nhận URL ký đúng, số tiền = tổng hoá đơn ×100, hạn = hạn của đơn; mỗi lần một txnRef mới', async () => {
    const a = await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', AUTH(buyer));
    expect(a.status).toBe(200);
    const url = new URL(a.body.data.paymentUrl);
    const q = Object.fromEntries(url.searchParams);
    expect(url.hostname).toBe('sandbox.vnpayment.vn');
    expect(vnpay.verifySignature(q, SECRET)).toBe(true);
    expect(q.vnp_Amount).toBe(String(Math.round(Number(order.invoice.totalAmount)) * 100));
    expect(q.vnp_TxnRef.startsWith(`${order.invoice.invoiceNo}-`)).toBe(true);
    expect(q.vnp_ReturnUrl).toBe(process.env.VNPAY_RETURN_URL);
    expect(q.vnp_ExpireDate).toMatch(/^\d{14}$/);
    await new Promise((r) => setTimeout(r, 5));
    const b = await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', AUTH(buyer));
    expect(new URL(b.body.data.paymentUrl).searchParams.get('vnp_TxnRef')).not.toBe(q.vnp_TxnRef);
  });

  test('id sai định dạng 400; đơn tiền mặt 409', async () => {
    expect((await api().post('/api/v1/my-orders/abc/vnpay-url').set('Authorization', AUTH(buyer))).status).toBe(400);
    const cash = (await placeOrder(buyer, 'cash')).body.data;
    expect((await api().post(`/api/v1/my-orders/${cash.id}/vnpay-url`).set('Authorization', AUTH(buyer))).status).toBe(409);
  });
});

describe('IPN của VNPay', () => {
  let order;
  let txnRef;
  let amountVnd;
  const state = async () => ({
    order: (await SalesOrder.findByPk(order.id)).status,
    payment: await Payment.findOne({ where: { invoiceId: order.invoice.id } })
  });
  const logs = (action) => ActivityLog.count({ where: { action, targetType: 'payment' } });

  beforeAll(async () => {
    order = (await placeOrder(buyer)).body.data;
    amountVnd = Math.round(Number(order.invoice.totalAmount));
    txnRef = vnpay.buildTxnRef(order.invoice.invoiceNo);
  });

  test('sai chữ ký → 97, đơn vẫn open', async () => {
    const q = signed({ txnRef, amountVnd });
    const res = await ipn({ ...q, vnp_SecureHash: q.vnp_SecureHash.replace(/.$/, (c) => (c === '0' ? '1' : '0')) });
    expect(res.status).toBe(200);
    expect(res.body.RspCode).toBe('97');
    expect((await state()).order).toBe('open');
  });

  test('không có chữ ký / mã website khác → 97', async () => {
    const { vnp_SecureHash, ...unsigned } = signed({ txnRef, amountVnd });
    expect((await ipn(unsigned)).body.RspCode).toBe('97');
    expect((await ipn(signed({ txnRef, amountVnd, tmnCode: 'KHAC0001' }))).body.RspCode).toBe('97');
    expect((await state()).order).toBe('open');
  });

  test('hoá đơn không tồn tại / không thuộc cổng VNPay → 01', async () => {
    expect((await ipn(signed({ txnRef: 'BD-1-99999999-ABC', amountVnd }))).body.RspCode).toBe('01');
    expect((await ipn(signed({ txnRef: 'khong-dung-dinh-dang', amountVnd }))).body.RspCode).toBe('01');
  });

  test('chữ ký đúng nhưng số tiền khác (khách trả thiếu) → 04, ghi nhật ký, đơn vẫn open', async () => {
    const before = await logs('payment.webhook_rejected');
    expect((await ipn(signed({ txnRef, amountVnd: amountVnd - 1000 }))).body.RspCode).toBe('04');
    expect((await ipn(signed({ txnRef, amountVnd: amountVnd + 1000 }))).body.RspCode).toBe('04');
    expect((await state()).order).toBe('open');
    expect(await logs('payment.webhook_rejected')).toBe(before + 2);
  });

  test('cổng báo thất bại (khách bấm huỷ, mã 24) → 00 nhưng đơn vẫn open, có nhật ký, khách thử lại được', async () => {
    const before = await logs('payment.vnpay_declined');
    expect((await ipn(signed({ txnRef, amountVnd, code: '24', status: '02' }))).body.RspCode).toBe('00');
    expect((await state()).order).toBe('open');
    expect(await logs('payment.vnpay_declined')).toBe(before + 1);
    expect((await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', AUTH(buyer))).status).toBe(200);
  });

  test('mã phản hồi 00 nhưng trạng thái giao dịch ≠ 00 → không tính là đã trả', async () => {
    expect((await ipn(signed({ txnRef, amountVnd, code: '00', status: '01' }))).body.RspCode).toBe('00');
    expect((await state()).order).toBe('open');
  });

  // Mã giao dịch VNPay là duy nhất toàn hệ thống (processWebhook từ chối dùng lại) nên mỗi lần chạy một mã mới.
  const ref1 = String(Date.now());

  test('thành công → 00: đơn paid, giao dịch paid kèm mã giao dịch VNPay; gửi lại → 02, không cộng lần hai', async () => {
    const q = signed({ txnRef, amountVnd, transactionNo: ref1 });
    expect((await ipn(q)).body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    const done = await state();
    expect(done.order).toBe('paid');
    expect(done.payment.status).toBe('paid');
    expect(done.payment.provider).toBe('vnpay');
    expect(done.payment.providerReference).toBe(ref1);
    expect((await Invoice.findByPk(order.invoice.id)).status).toBe('paid');

    expect((await ipn(q)).body.RspCode).toBe('02');
    expect((await ipn(signed({ txnRef, amountVnd, transactionNo: `${ref1}9` }))).body.RspCode).toBe('02');
    expect((await state()).payment.providerReference).toBe(ref1);
  });

  test('đơn đã trả thì không lấy URL thanh toán nữa (409)', async () => {
    expect((await api().post(`/api/v1/my-orders/${order.id}/vnpay-url`).set('Authorization', AUTH(buyer))).status).toBe(409);
  });

  test('đơn đã huỷ rồi mới có tiền về → không tự chuyển thành paid, không trả 00', async () => {
    const o = (await placeOrder(buyer)).body.data;
    expect((await api().post(`/api/v1/my-orders/${o.id}/cancel`).set('Authorization', AUTH(buyer))).status).toBe(200);
    const res = await ipn(signed({ txnRef: vnpay.buildTxnRef(o.invoice.invoiceNo), amountVnd: Math.round(Number(o.invoice.totalAmount)) }));
    expect(res.body.RspCode).not.toBe('00');
    expect((await SalesOrder.findByPk(o.id)).status).toBe('cancelled');
  });

  test('VNPay chưa cấu hình → 503', async () => {
    const saved = process.env.VNPAY_TMN_CODE;
    delete process.env.VNPAY_TMN_CODE;
    try {
      expect((await api().get('/api/v1/payments/vnpay/ipn').query({ vnp_TxnRef: 'x' })).status).toBe(503);
      expect((await api().get('/api/v1/payments/vnpay/return').query({ vnp_TxnRef: 'x' })).status).toBe(503);
    } finally { process.env.VNPAY_TMN_CODE = saved; }
  });
});

describe('trang quay về', () => {
  let order;
  let txnRef;
  let amountVnd;
  beforeAll(async () => {
    order = (await placeOrder(buyer)).body.data;
    amountVnd = Math.round(Number(order.invoice.totalAmount));
    txnRef = vnpay.buildTxnRef(order.invoice.invoiceNo);
  });

  test('chữ ký sai → valid:false, không lộ mã đơn', async () => {
    const q = signed({ txnRef, amountVnd });
    const res = await api().get('/api/v1/payments/vnpay/return').query({ ...q, vnp_Amount: '100' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ valid: false });
  });

  test('IPN chưa tới: gatewaySuccess=true nhưng paid=false (không tin tham số trên URL)', async () => {
    const res = await api().get('/api/v1/payments/vnpay/return').query(signed({ txnRef, amountVnd }));
    expect(res.body.data).toMatchObject({ valid: true, orderId: order.id, gatewaySuccess: true, paid: false, amount: amountVnd });
  });

  test('sau IPN: paid=true; cổng báo thất bại: gatewaySuccess=false', async () => {
    const q = signed({ txnRef, amountVnd });
    await ipn(q);
    expect((await api().get('/api/v1/payments/vnpay/return').query(q)).body.data.paid).toBe(true);
    const failed = signed({ txnRef, amountVnd, code: '24', status: '02' });
    expect((await api().get('/api/v1/payments/vnpay/return').query(failed)).body.data).toMatchObject({ valid: true, gatewaySuccess: false });
  });
});

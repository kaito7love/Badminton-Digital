// Kế hoạch 71 · E3 — quầy xem, chốt và huỷ đơn khách đặt online, trên app + DB thật:
// lọc channel=online, chốt tiền mặt, huỷ có lý do (kho trả lại, hoá đơn chờ chuyển khoản bị void, nhật ký có lý do,
// khách nhận thông báo KHÔNG chứa lý do), và ranh giới: chi nhánh khác 404, đơn đã trả 400, thiếu lý do 400, khách 403.
process.env.VNPAY_TMN_CODE = process.env.VNPAY_TMN_CODE || 'SECTEST1';
process.env.VNPAY_HASH_SECRET = process.env.VNPAY_HASH_SECRET || 'KHOA-GIA-CHI-DE-TEST-VNPAY-0123456789';
process.env.VNPAY_RETURN_URL = process.env.VNPAY_RETURN_URL || 'https://shop.test/thanh-toan/vnpay';

const { api, bearer, sequelize, registerCustomer, tokenFor, unique } = require('./helpers');
const { SalesOrder, ProductVariant, Product, ProductStock, Invoice, Payment, ActivityLog, CustomerNotification, Customer } = require('../src/models');
const InventoryService = require('../src/services/InventoryService');

afterAll(async () => { await sequelize.close(); });

const STAFF_CN1 = bearer('employeeCn1');
const STAFF_CN2 = bearer('employeeCn2');
let buyer;
let variantId;

const stockOf = async () => Number((await ProductStock.findOne({ where: { productVariantId: variantId, branchId: 1 } }))?.quantity || 0);

const placeOrder = async (paymentMethod = 'cash', quantity = 2) => {
  const res = await api().post('/api/v1/my-orders').set('Authorization', `Bearer ${tokenFor(buyer)}`).send({
    branchId: 1, items: [{ variantId, quantity }], contactName: 'Khách thử E3', contactPhone: buyer.phone, paymentMethod
  });
  if (res.status !== 201) throw new Error(`placeOrder(${paymentMethod}) ${res.status}: ${res.body.message}`);
  return res.body.data;
};

const cancel = (id, auth, body) => api().post(`/api/v1/sales-orders/${id}/cancel`).set('Authorization', auth).send(body);

beforeAll(async () => {
  buyer = await registerCustomer(unique());
  const variant = await ProductVariant.findOne({ include: [{ model: Product, as: 'product', where: { isActive: true, productType: 'retail' } }], order: [['id', 'ASC']] });
  if (!variant) throw new Error('DB thử không có biến thể bán lẻ nào');
  variantId = variant.id;
  // Nhập thêm hàng để test không phụ thuộc tồn kho còn lại của lần chạy trước.
  const transaction = await sequelize.transaction();
  try {
    await InventoryService.postMovement({ branchId: 1, productVariantId: variantId, type: 'adjustment_in', quantity: 30, note: 'test E3', transaction });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
});

describe('GET /sales-orders?channel=online', () => {
  test('chỉ trả đơn online của chi nhánh, có dòng hàng + thông tin liên hệ', async () => {
    const order = await placeOrder('cash', 1);
    const res = await api().get('/api/v1/sales-orders').query({ channel: 'online', status: 'open', limit: 50 }).set('Authorization', STAFF_CN1);
    expect(res.status).toBe(200);
    expect(res.body.data.every((o) => o.channel === 'online' && o.status === 'open' && o.branchId === 1)).toBe(true);
    const row = res.body.data.find((o) => o.id === order.id);
    expect(row).toBeTruthy();
    expect(row.contactName).toBe('Khách thử E3');
    expect(row.lines[0].variant.product.name).toBeTruthy();
    // Chi nhánh khác không thấy đơn này.
    const other = await api().get('/api/v1/sales-orders').query({ channel: 'online', limit: 50 }).set('Authorization', STAFF_CN2);
    expect(other.body.data.some((o) => o.id === order.id)).toBe(false);
  });

  test('channel / status lạ → 400', async () => {
    expect((await api().get('/api/v1/sales-orders').query({ channel: 'web' }).set('Authorization', STAFF_CN1)).status).toBe(400);
    expect((await api().get('/api/v1/sales-orders').query({ status: 'pending' }).set('Authorization', STAFF_CN1)).status).toBe(400);
  });
});

describe('chốt đơn online tiền mặt tại quầy', () => {
  test('checkout cash → paid, có hoá đơn; sau đó không huỷ được nữa (400)', async () => {
    const order = await placeOrder('cash', 1);
    const res = await api().post(`/api/v1/sales-orders/${order.id}/checkout`).set('Authorization', STAFF_CN1).send({ paymentMethod: 'cash' });
    expect(res.status).toBe(201);
    expect(res.body.data.paymentStatus).toBe('paid');
    expect((await SalesOrder.findByPk(order.id)).status).toBe('paid');
    const again = await cancel(order.id, STAFF_CN1, { reason: 'thử huỷ đơn đã trả' });
    expect(again.status).toBe(400);
  });
});

describe('POST /sales-orders/:id/cancel cho đơn online', () => {
  test('đơn tiền mặt + lý do → huỷ, hàng về kho, nhật ký có lý do, khách nhận thông báo không có lý do', async () => {
    const before = await stockOf();
    const order = await placeOrder('cash', 2);
    expect(await stockOf()).toBe(before - 2);

    const res = await cancel(order.id, STAFF_CN1, { reason: '  Khách không tới lấy hàng  ' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
    expect(await stockOf()).toBe(before);

    const log = await ActivityLog.findOne({ where: { action: 'sales_order.cancelled', targetId: order.id } });
    expect(log).toBeTruthy();
    const newValues = typeof log.newValues === 'string' ? JSON.parse(log.newValues) : log.newValues;
    expect(newValues).toMatchObject({ status: 'cancelled', channel: 'online', reason: 'Khách không tới lấy hàng' });

    const customer = await Customer.findOne({ where: { userId: buyer.id } });
    const note = await CustomerNotification.findOne({ where: { customerId: customer.id, type: 'order.cancelled_by_staff' }, order: [['id', 'DESC']] });
    expect(note).toBeTruthy();
    expect(note.body).toContain(`Đơn #${order.id}`);
    expect(note.body).not.toContain('Khách không tới lấy hàng');
    expect(note.bookingId).toBeNull();

    // Khách đọc được thông báo của mình qua API; đơn của khách hiện "cancelled".
    const mine = await api().get('/api/v1/notifications').set('Authorization', `Bearer ${tokenFor(buyer)}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.items.some((n) => n.id === note.id)).toBe(true);
    const myOrder = await api().get(`/api/v1/my-orders/${order.id}`).set('Authorization', `Bearer ${tokenFor(buyer)}`);
    expect(myOrder.body.data.status).toBe('cancelled');
  });

  test('đơn VNPay đang chờ trả → huỷ thì hoá đơn void, giao dịch cancelled', async () => {
    const order = await placeOrder('vnpay', 1);
    const res = await cancel(order.id, STAFF_CN1, { reason: 'Khách đổi ý, gọi điện báo huỷ' });
    expect(res.status).toBe(200);
    const invoice = await Invoice.findOne({ where: { salesOrderId: order.id } });
    expect(invoice.status).toBe('void');
    expect((await Payment.findOne({ where: { invoiceId: invoice.id } })).status).toBe('cancelled');
  });

  test('thiếu lý do / chỉ khoảng trắng → 400, đơn vẫn mở, kho không đổi', async () => {
    const order = await placeOrder('cash', 1);
    const stock = await stockOf();
    expect((await cancel(order.id, STAFF_CN1, {})).status).toBe(400);
    expect((await cancel(order.id, STAFF_CN1, { reason: '   ' })).status).toBe(400);
    expect((await SalesOrder.findByPk(order.id)).status).toBe('open');
    expect(await stockOf()).toBe(stock);
  });

  test('nhân viên chi nhánh khác → 404; khách gọi API nhân viên → 403', async () => {
    const order = await placeOrder('cash', 1);
    expect((await cancel(order.id, STAFF_CN2, { reason: 'x' })).status).toBe(404);
    expect((await cancel(order.id, `Bearer ${tokenFor(buyer)}`, { reason: 'x' })).status).toBe(403);
    expect((await SalesOrder.findByPk(order.id)).status).toBe('open');
  });
});

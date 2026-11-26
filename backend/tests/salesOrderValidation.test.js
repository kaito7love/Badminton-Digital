// Kế hoạch 71 · E3 — lọc danh sách đơn theo kênh và lý do huỷ đơn.
const express = require('express');
const request = require('supertest');
const { listOrdersRules, cancelOrderRules } = require('../src/validations/salesOrderValidation');

const createApp = () => {
  const app = express();
  app.use(express.json());
  app.get('/sales-orders', listOrdersRules, (req, res) => res.status(200).json(req.query));
  app.post('/sales-orders/:id/cancel', cancelOrderRules, (req, res) => res.status(200).json(req.body));
  return app;
};

describe('listOrdersRules', () => {
  test.each([
    ['', 200], ['?channel=online', 200], ['?channel=pos&status=open', 200], ['?status=', 200],
    ['?channel=shop', 400], ['?status=pending', 400], ['?channel=online&status=refunded', 400]
  ])('GET /sales-orders%s → %i', async (qs, status) => {
    expect((await request(createApp()).get(`/sales-orders${qs}`)).status).toBe(status);
  });
});

describe('cancelOrderRules', () => {
  test('lý do tuỳ chọn ở tầng validator (đơn tại quầy không cần), được cắt khoảng trắng', async () => {
    expect((await request(createApp()).post('/sales-orders/3/cancel').send({})).status).toBe(200);
    const res = await request(createApp()).post('/sales-orders/3/cancel').send({ reason: '  Khách không tới  ' });
    expect(res.status).toBe(200);
    expect(res.body.reason).toBe('Khách không tới');
  });

  test('lý do không phải chuỗi hoặc quá 255 ký tự → 400; id hỏng → 400', async () => {
    expect((await request(createApp()).post('/sales-orders/3/cancel').send({ reason: 12 })).status).toBe(400);
    expect((await request(createApp()).post('/sales-orders/3/cancel').send({ reason: 'x'.repeat(256) })).status).toBe(400);
    expect((await request(createApp()).post('/sales-orders/abc/cancel').send({ reason: 'x' })).status).toBe(400);
  });
});

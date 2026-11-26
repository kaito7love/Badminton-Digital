import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// Kế hoạch 71 · E3 — thẻ đơn online ở quầy: nút nào hiện cho đơn nào. Dựng bằng react-dom/server (repo không dùng jsdom).
vi.mock('../../services/apiServices', () => ({ salesOrderService: {} }));
vi.mock('../../contexts/BranchContext', () => ({ useBranch: () => ({ activeTimezone: 'Asia/Ho_Chi_Minh' }) }));
const { OrderCard } = await import('./OnlineOrdersTab');

const line = { id: 1, variantId: 4, quantity: 2, lineTotal: '20000', variant: { size: null, color: null, product: { name: 'Nước suối' } } };
const cash = { id: 21, status: 'open', paymentMethod: 'cash', createdAt: '2026-11-26T03:00:00Z', contactName: 'Khách E3', contactPhone: '0912345678', customerNote: 'Chiều qua lấy', lines: [line] };
const vnpay = { ...cash, id: 22, paymentMethod: 'transfer', paymentDeadlineAt: '2026-11-26T03:30:00Z', invoice: { totalAmount: '20000', payment: { provider: 'vnpay' } } };
const noop = () => {};
const card = (order, extra = {}) => renderToStaticMarkup(
  <OrderCard order={order} timezone="Asia/Ho_Chi_Minh" busy={false} cancelling={false} onCollect={noop} onStartCancel={noop} onCancel={noop} onCloseCancel={noop} {...extra} />
);

describe('OrderCard', () => {
  test('đơn tiền mặt: thông tin khách, dòng hàng, tổng; nút thu tiền + huỷ', () => {
    const html = card(cash);
    expect(html).toContain('aria-label="Đơn #21"');
    expect(html).toContain('Khách E3 · 0912345678');
    expect(html).toContain('Chiều qua lấy');
    expect(html).toContain('Nước suối');
    expect(html).toContain('Tổng 20.000đ');
    expect(html).toContain('Tiền mặt tại quầy');
    expect(html).toContain('Khách đã nhận – thu tiền');
    expect(html).toContain('Huỷ đơn');
  });

  test('đơn VNPay: không có nút thu tay, có hạn thanh toán (giờ chi nhánh), vẫn huỷ được', () => {
    const html = card(vnpay);
    expect(html).toContain('VNPay');
    expect(html).not.toContain('Khách đã nhận – thu tiền');
    expect(html).toContain('hạn 10:30');
    expect(html).toContain('Huỷ đơn');
  });

  test('đang huỷ: ô lý do có nhãn gắn đúng ô, nút xác nhận tắt khi chưa nhập, ẩn hai nút chính', () => {
    const html = card(cash, { cancelling: true });
    expect(html).toMatch(/<label for="cancel-reason-21"/);
    expect(html).toMatch(/<textarea[^>]*id="cancel-reason-21"/);
    expect(html).toMatch(/maxLength="255"|maxlength="255"/);
    expect(html).toMatch(/<button type="submit" disabled=""/);
    expect(html).not.toContain('Khách đã nhận – thu tiền');
  });
});

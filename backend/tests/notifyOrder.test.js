// Kế hoạch 71 · E3 — NotificationService.notifyOrder: chỉ báo khách có tài khoản, ghi trong transaction của nơi gọi.
const NotificationService = require('../src/services/NotificationService');
const { Customer, CustomerNotification } = require('../src/models');

describe('NotificationService.notifyOrder', () => {
  const trx = { id: 'trx' };
  afterEach(() => jest.restoreAllMocks());

  test('khách có tài khoản → một dòng thông báo, bookingId null, cùng transaction', async () => {
    jest.spyOn(Customer, 'findByPk').mockResolvedValue({ id: 41, userId: 9, fullName: 'Khách A', email: 'a@x.vn' });
    const create = jest.spyOn(CustomerNotification, 'create').mockImplementation(async (row) => ({ id: 5, ...row }));

    const result = await NotificationService.notifyOrder('order.cancelled_by_staff', { id: 12, branchId: 2, customerId: 41 }, { transaction: trx });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      customerId: 41, branchId: 2, type: 'order.cancelled_by_staff', bookingId: null, title: 'Cửa hàng đã huỷ đơn hàng'
    }), { transaction: trx });
    expect(create.mock.calls[0][0].body).toContain('Đơn #12');
    expect(result.delivery).toEqual({ customerId: 41, userId: 9, fullName: 'Khách A', fallbackEmail: 'a@x.vn' });
  });

  test('đơn không gắn khách, hoặc khách không có tài khoản → null, không ghi gì', async () => {
    const create = jest.spyOn(CustomerNotification, 'create').mockResolvedValue({});
    expect(await NotificationService.notifyOrder('order.cancelled_by_staff', { id: 1, customerId: null }, { transaction: trx })).toBeNull();
    jest.spyOn(Customer, 'findByPk').mockResolvedValue({ id: 41, userId: null });
    expect(await NotificationService.notifyOrder('order.cancelled_by_staff', { id: 1, customerId: 41 }, { transaction: trx })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});

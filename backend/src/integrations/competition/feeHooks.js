const logger = require('../../utils/logger');
const { errorFields } = logger;

// Cầu nối mỏng giữa đường tiền (PaymentService) và dịch vụ lệ phí thi đấu: PaymentService không được biết cấu hình / HTTP của
// competition-service, còn feeService không được import PaymentService (vòng tròn). Dịch vụ lệ phí tự đăng ký ở đây khi khởi động
// (server.js); chưa đăng ký (test, tích hợp tắt) thì mọi hàm là no-op.
let service = null;

const register = (instance) => { service = instance; };
const reset = () => { service = null; };

/**
 * Gọi SAU KHI giao dịch tiền đã commit: nếu hoá đơn thuộc một khoản lệ phí thi đấu thì xác nhận giữ chỗ ở service thi đấu.
 * Không bao giờ ném lỗi — tiền đã nhận, lỗi gọi service chỉ để lại trạng thái `paid` cho tác vụ quét thử lại.
 */
const afterInvoicePaid = async (invoiceId) => {
  if (!service) return;
  try {
    await service.confirmByInvoice(invoiceId);
  } catch (err) {
    logger.error({ invoiceId, ...errorFields(err) }, 'Xác nhận giữ chỗ thi đấu sau thanh toán lỗi — tác vụ quét sẽ thử lại');
  }
};

module.exports = { register, reset, afterInvoicePaid };

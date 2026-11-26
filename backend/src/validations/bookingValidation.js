const { body, query, param, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/responseHandler');
const { isValidPhone } = require('../utils/phone');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => ({ field: err.path, message: err.msg }));
    return errorResponse(res, 'Validation failed', formattedErrors, 400);
  }
  next();
};

// Dùng chung cho đặt hộ (customerPhone) và mở sân (guestPhone): SĐT là khoá nhận diện khách
// xuyên chi nhánh nên không nhận số rác như "123" (báo cáo 40, F2).
const optionalValidPhone = (value) => {
  if (!isValidPhone(value)) throw new Error('Số điện thoại không hợp lệ.');
  return true;
};

// "HH:mm" / "HH:mm:ss", 00:00–23:59 — không có "24:00": một lịch nằm trong một ngày.
const TIME_OF_DAY = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;

const BOOKING_STATUSES =['pending', 'confirmed', 'cancelled', 'completed'];

// Danh sách đặt sân: trước đây không có validator, `date=abc` đi thẳng vào SQL và trả 500 (báo cáo 40, F1).
const listBookingsRules = [
  query('date').optional()
    .matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/).withMessage('Ngày phải có dạng YYYY-MM-DD')
    .bail().isISO8601({ strict: true, strictSeparator: true }).withMessage('Ngày không tồn tại'),
  query('courtId').optional().isInt({ min: 1, max: 2147483647 }).withMessage('Court ID must be an integer'),
  query('status').optional().isIn(BOOKING_STATUSES).withMessage('Trạng thái phải là pending, confirmed, cancelled hoặc completed'),
  query('sort').optional().isIn(['asc', 'desc']).withMessage('sort phải là asc hoặc desc'),
  validate
];

const createBookingRules = [
  body('courtId').isInt({ min: 1, max: 2147483647 }).withMessage('Court ID is required and must be an integer'),
  body('customerId').optional({ nullable: true }).isInt({ min: 1, max: 2147483647 }).withMessage('Customer ID must be an integer'),
  body('customerName').optional({ nullable: true }).isString().trim().isLength({ max: 100 }).withMessage('Customer name must be a string up to 100 characters'),
  body('customerPhone').optional({ nullable: true }).isString().trim().isLength({ max: 20 }).withMessage('Customer phone must be a string up to 20 characters'),
  // Khách vãng lai có thể không để lại SĐT; có nhập thì phải là số hợp lệ như lúc tự đăng ký.
  body('customerPhone').optional({ nullable: true, checkFalsy: true }).custom(optionalValidPhone),
  body('bookingDate').isISO8601().withMessage('Booking date must be a valid date (YYYY-MM-DD)'),
  body('startTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/).withMessage('Start time must be HH:mm or HH:mm:ss'),
  body('endTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/).withMessage('End time must be HH:mm or HH:mm:ss'),
  validate
];

// Sửa lịch chỉ đổi được sân, ngày và giờ. Trước đây validator chỉ chặn `status`
// còn service ghi nguyên body, nên gửi `branchId` là lịch biến khỏi chi nhánh và
// khung giờ đó đặt trùng được, gửi `createdBy` là giả người tạo. Muốn đổi khách
// thì huỷ lịch và tạo lịch mới. BookingService.pickEditableFields lọc lại đúng
// danh sách này.
const EDITABLE_BOOKING_FIELDS = ['courtId', 'bookingDate', 'startTime', 'endTime'];

const rejectUneditableBookingFields = (req, res, next) => {
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const rejected = Object.keys(payload).filter((key) => !EDITABLE_BOOKING_FIELDS.includes(key));
  if (rejected.length) {
    return errorResponse(
      res,
      `Không sửa được các trường: ${rejected.join(', ')}`,
      rejected.map((field) => ({ field, message: 'Đổi lịch chỉ đổi được sân, ngày và giờ' })),
      400
    );
  }
  next();
};

const updateBookingRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Booking ID must be an integer'),
  rejectUneditableBookingFields,
  body('courtId').optional().isInt({ min: 1, max: 2147483647 }).withMessage('Court ID must be an integer'),
  body('bookingDate').optional().isISO8601().withMessage('Booking date must be valid'),
  body('startTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/).withMessage('Start time must be HH:mm or HH:mm:ss'),
  body('endTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/).withMessage('End time must be HH:mm or HH:mm:ss'),
  validate
];

const checkAvailabilityRules = [
  query('courtId').isInt({ min: 1, max: 2147483647 }).withMessage('Court ID is required'),
  query('bookingDate').isISO8601().withMessage('Booking date is required (YYYY-MM-DD)'),
  // Cùng dạng giờ với createBookingRules (E6): trước đây chỉ notEmpty nên '25:00' được trả "còn trống" và 'abc' thành 500.
  query('startTime').matches(TIME_OF_DAY).withMessage('Giờ bắt đầu phải dạng HH:mm (00:00–23:59)'),
  query('endTime').matches(TIME_OF_DAY).withMessage('Giờ kết thúc phải dạng HH:mm (00:00–23:59)'),
  validate
];

module.exports = {
  EDITABLE_BOOKING_FIELDS,
  rejectUneditableBookingFields,
  optionalValidPhone,
  BOOKING_STATUSES,
  listBookingsRules,
  createBookingRules,
  updateBookingRules,
  checkAvailabilityRules
};

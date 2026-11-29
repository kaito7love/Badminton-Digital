const { body, param, query, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/responseHandler');
const { DISCOUNT_REASON_MAX_LENGTH } = require('../utils/discountPolicy');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => ({ field: err.path, message: err.msg }));
    return errorResponse(res, 'Validation failed', formattedErrors, 400);
  }
  next();
};

const createOrderRules = [
  body('customerId').optional({ nullable: true }).isInt({ min: 1, max: 2147483647 }),
  validate
];

const addLineRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Sales order ID must be an integer'),
  body('variantId').isInt({ min: 1, max: 2147483647 }).withMessage('variantId is required'),
  body('quantity').isInt({ min: 1 }).withMessage('quantity must be at least 1'),
  validate
];

const removeLineRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Sales order ID must be an integer'),
  param('lineId').isInt({ min: 1, max: 2147483647 }).withMessage('Line ID must be an integer'),
  validate
];

const applyVoucherRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Sales order ID must be an integer'),
  body('voucherCode').optional({ nullable: true }).trim().isLength({ max: 32 }).withMessage('Mã giảm giá không hợp lệ'),
  validate
];

// Danh sách đơn: lọc theo kênh (tab "Đơn online") và trạng thái — giá trị lạ là 400, không phải 500 của ENUM.
const listOrdersRules = [
  query('channel').optional().isIn(['session', 'pos', 'online']).withMessage('Kênh bán không hợp lệ'),
  query('status').optional({ values: 'falsy' }).isIn(['draft', 'open', 'paid', 'cancelled']).withMessage('Trạng thái đơn không hợp lệ'),
  validate
];

const cancelOrderRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Sales order ID must be an integer'),
  // Bắt buộc với đơn online (service kiểm, vì validator chưa biết kênh của đơn); đơn tại quầy thì bỏ trống được.
  body('reason').optional({ nullable: true }).isString().withMessage('Lý do huỷ không hợp lệ').trim().isLength({ max: 255 }).withMessage('Lý do huỷ tối đa 255 ký tự'),
  validate
];

const checkoutRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Sales order ID must be an integer'),
  body('paymentMethod').optional().isIn(['cash', 'transfer']),
  body('discountAmount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Số tiền giảm giá phải là số không âm').toFloat(),
  body('discountReason')
    .optional({ nullable: true })
    .isString().withMessage('Lý do giảm giá không hợp lệ')
    .trim()
    .isLength({ max: DISCOUNT_REASON_MAX_LENGTH }).withMessage(`Lý do giảm giá tối đa ${DISCOUNT_REASON_MAX_LENGTH} ký tự`),
  validate
];

module.exports = {
  createOrderRules,
  addLineRules,
  removeLineRules,
  applyVoucherRules,
  listOrdersRules,
  cancelOrderRules,
  checkoutRules
};

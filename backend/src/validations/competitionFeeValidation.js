const { param, query, body, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/responseHandler');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return errorResponse(res, 'Validation failed', errors.array().map((err) => ({ field: err.path, message: err.msg })), 400);
  }
  return next();
};

const feeIdRules = [param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Mã khoản lệ phí không hợp lệ'), validate];
const listRules = [
  query('status').optional().isIn(['pending', 'paid', 'confirmed', 'paid_unconfirmed', 'expired', 'cancelled']).withMessage('Trạng thái không hợp lệ'),
  validate
];
const mineRules = [
  query('kind').optional().isIn(['tournament', 'session']).withMessage('Loại không hợp lệ'),
  query('targetId').optional().isString().isLength({ min: 1, max: 64 }).withMessage('Mã giải / buổi không hợp lệ'),
  validate
];
const resolveRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('Mã khoản lệ phí không hợp lệ'),
  body('note').optional({ nullable: true }).isString().isLength({ max: 255 }).withMessage('Ghi chú tối đa 255 ký tự'),
  validate
];

module.exports = { feeIdRules, listRules, mineRules, resolveRules };

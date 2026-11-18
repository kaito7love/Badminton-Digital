const { query, param, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/responseHandler');

// Trang /audit (kế hoạch 44): mọi tham số lọc được kiểm ở cửa vào — sai định dạng trả 400 chứ không vào SQL.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (v) => {
  if (typeof v !== 'string' || !DATE_ONLY.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};
const idRule = (name) => query(name).optional({ checkFalsy: true }).isInt({ min: 1, max: 2147483647 }).withMessage(`${name} phải là số nguyên dương`);
const strRule = (name, max) => query(name).optional({ checkFalsy: true }).isString().withMessage(`${name} phải là chuỗi`).bail()
  .isLength({ max }).withMessage(`${name} tối đa ${max} ký tự`);
const dateRule = (name) => query(name).optional({ checkFalsy: true }).custom((v) => {
  if (!isRealDate(v)) throw new Error(`${name} phải là ngày hợp lệ dạng YYYY-MM-DD`);
  return true;
});

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return errorResponse(res, 'Validation failed', errors.array().map((e) => ({ field: e.path, message: e.msg })), 400);
  }
  next();
};

const filterRules = [
  idRule('branchId'), idRule('actorId'), idRule('targetId'),
  strRule('role', 40), strRule('action', 400), strRule('targetType', 50), strRule('requestId', 64), strRule('ip', 45), strRule('q', 100),
  query('outcome').optional({ checkFalsy: true }).isIn(['success', 'failure']).withMessage('outcome phải là success hoặc failure'),
  dateRule('from'), dateRule('to'),
  query('page').optional({ checkFalsy: true }).isInt({ min: 1, max: 1000000 }).withMessage('page không hợp lệ'),
  query('limit').optional({ checkFalsy: true }).isInt({ min: 1, max: 100 }).withMessage('limit phải từ 1 đến 100'),
  validate
];

const idParamRules = [
  param('id').isInt({ min: 1, max: 2147483647 }).withMessage('id không hợp lệ'),
  validate
];

module.exports = { filterRules, idParamRules };

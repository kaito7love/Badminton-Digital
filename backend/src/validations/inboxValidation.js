const { query, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/responseHandler');
const { GROUPS } = require('../utils/staffNotificationRules');

const listInboxRules = [
  query('limit').optional({ checkFalsy: true }).isInt({ min: 1, max: 50 }).withMessage('limit phải từ 1 đến 50'),
  query('group').optional({ checkFalsy: true }).isIn(GROUPS).withMessage(`group phải là một trong: ${GROUPS.join(', ')}`),
  query('unread').optional({ checkFalsy: true }).isIn(['true', 'false']).withMessage('unread phải là true hoặc false'),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return errorResponse(res, 'Validation failed', errors.array().map((e) => ({ field: e.path, message: e.msg })), 400);
    }
    next();
  }
];

module.exports = { listInboxRules };

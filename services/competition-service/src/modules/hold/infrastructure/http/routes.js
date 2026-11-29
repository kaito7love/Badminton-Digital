const express = require('express');
const asyncHandler = require('../../../../platform/http/asyncHandler');
const { requireScope } = require('../../../../platform/http/auth');
const { ok } = require('../../../../platform/http/envelope');
const { AppError } = require('../../../../platform/http/errors');

// Chỉ app chính (scope `hold:manage`) gọi — gateway KHÔNG cấp scope này cho khách hay nhân viên (xem roleScopes ở backend).
const createHoldRouter = ({ holds, idempotency }) => {
  const router = express.Router();

  router.get('/holds/:id', requireScope('hold:manage'), asyncHandler(async (req, res) => ok(res, await holds.get({ auth: req.auth, id: req.params.id }))));

  router.post(
    '/holds/:id/confirm',
    requireScope('hold:manage'),
    idempotency.middleware,
    asyncHandler(async (req, res) => {
      const { hold, outcome } = await holds.confirm({ auth: req.auth, id: req.params.id, requestId: req.requestId });
      if (outcome === holds.OUTCOME.NO_SEAT) {
        throw new AppError(409, 'HOLD_NO_SEAT', 'Giữ chỗ đã hết hạn và chỗ đã có người khác — cần hoàn tiền cho khách', [{ field: 'holdId', message: hold.id }]);
      }
      return ok(res, { hold, outcome }, { message: 'Đã xác nhận đăng ký' });
    })
  );

  router.post(
    '/holds/:id/release',
    requireScope('hold:manage'),
    idempotency.middleware,
    asyncHandler(async (req, res) => ok(res, { hold: await holds.release({ auth: req.auth, id: req.params.id, requestId: req.requestId, reason: 'payment_failed' }) }, { message: 'Đã nhả chỗ' }))
  );

  return router;
};

module.exports = { createHoldRouter };

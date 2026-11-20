const express = require('express');
// Giao diện công khai của module `hold` (giữ chỗ chờ thanh toán, kế hoạch 59). Không phụ thuộc module nào:
// tournament / session phụ thuộc vào nó và đăng ký resolver (tạo đăng ký thật khi xác nhận, đôn người chờ khi nhả).
const { defineHoldModels } = require('./infrastructure/models');
const { createHoldService } = require('./application/holdService');
const { createHoldRouter } = require('./infrastructure/http/routes');

const createHoldModule = ({ models, sequelize, platform, config }) => {
  const service = createHoldService({ models, sequelize, platform, ttlMinutes: config.holds.ttlMinutes });
  const router = express.Router();
  router.use(createHoldRouter({ holds: service, idempotency: platform.idempotency }));
  return { service, router };
};

module.exports = { defineHoldModels, createHoldModule };

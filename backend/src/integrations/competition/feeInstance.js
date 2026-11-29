const { getCompetitionConfig } = require('./config');
const { createFeeService } = require('./feeService');

// Một dịch vụ lệ phí cho cả tiến trình (cùng ngắt mạch tới competition-service). Tích hợp tắt → null, controller trả 503.
let instance = null;
const getFeeService = () => {
  const config = getCompetitionConfig();
  if (!config.enabled) return null;
  if (!instance) instance = createFeeService({ config });
  return instance;
};
const resetFeeService = () => { instance = null; };

module.exports = { getFeeService, resetFeeService };

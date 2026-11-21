const express = require('express');
const router = express.Router();
const controller = require('../controllers/competitionFeeController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const branchContextMiddleware = require('../middleware/branchContextMiddleware');
const { feeIdRules, listRules, mineRules, resolveRules } = require('../validations/competitionFeeValidation');

// Lệ phí đăng ký thi đấu thu online (kế hoạch 59, D2). Khách chỉ thấy / trả khoản CỦA MÌNH (khác chủ → 404); quầy đối soát theo chi nhánh.
// Đăng ký (tạo giữ chỗ + hoá đơn + URL VNPay) đi qua cổng /api/v1/competition/me/... — không có route tạo ở đây.
router.get('/reconciliation', authMiddleware, branchContextMiddleware, roleMiddleware(['admin', 'branch_manager', 'employee']), listRules, controller.listForStaff);
router.post('/:id/resolve-refunded', authMiddleware, branchContextMiddleware, roleMiddleware(['admin', 'branch_manager']), resolveRules, controller.resolveRefunded);
router.get('/mine', authMiddleware, roleMiddleware(['customer']), mineRules, controller.listMine);
router.get('/:id', authMiddleware, roleMiddleware(['customer']), feeIdRules, controller.getMine);
router.post('/:id/vnpay-url', authMiddleware, roleMiddleware(['customer']), feeIdRules, controller.createPayUrl);

module.exports = router;

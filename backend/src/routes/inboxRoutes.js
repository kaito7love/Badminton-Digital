const express = require('express');
const router = express.Router();
const inboxController = require('../controllers/inboxController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const branchContextMiddleware = require('../middleware/branchContextMiddleware');
const { listInboxRules } = require('../validations/inboxValidation');

// Thông báo của nhân sự (kế hoạch 44, phần B): admin / quản lý / nhân viên. Khách có `/notifications` riêng.
// Chi nhánh lấy từ branchContextMiddleware; admin xem gộp mọi chi nhánh.
router.use(authMiddleware, branchContextMiddleware, roleMiddleware(['admin', 'branch_manager', 'employee']));

router.get('/', listInboxRules, inboxController.list);
router.put('/read', inboxController.markRead);

module.exports = router;

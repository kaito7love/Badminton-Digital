const express = require('express');
const router = express.Router();
const auditController = require('../controllers/auditController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const { filterRules, idParamRules } = require('../validations/auditValidation');

// Nhật ký kiểm toán toàn hệ thống (kế hoạch 44): CHỈ admin, không gắn chi nhánh. Chỉ-đọc + xuất; không có route sửa/xoá.
router.use(authMiddleware, roleMiddleware(['admin']));

router.get('/logs', filterRules, auditController.list);
router.get('/logs/:id', idParamRules, auditController.getById);
router.get('/facets', auditController.facets);
router.get('/summary', auditController.summary);
router.get('/export', filterRules, auditController.exportCsv);

module.exports = router;

const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const branchContextMiddleware = require('../middleware/branchContextMiddleware');
const { isVnpayEnabled } = require('../utils/paymentConfig');
const paymentWebhookAuth = require('../middleware/paymentWebhookAuth');
const { checkoutRules, webhookRules } = require('../validations/paymentValidation');

// Công khai (dịch vụ báo có gọi vào), nên secret được kiểm trước cả validation.
router.post('/webhook', paymentWebhookAuth, webhookRules, paymentController.processWebhook);

// VNPay: IPN (VNPay → máy chủ) và kết quả quay về (trình duyệt khách → trang kết quả). Công khai, bảo vệ bằng chữ ký
// HMAC của chính VNPay trên từng request — không có header secret như webhook chuyển khoản.
const vnpayConfigured = (req, res, next) => {
  if (isVnpayEnabled()) return next();
  return res.status(503).json({ success: false, data: null, message: 'VNPay chưa được cấu hình', errors: null });
};
router.get('/vnpay/ipn', vnpayConfigured, paymentController.vnpayIpn);
router.get('/vnpay/return', vnpayConfigured, paymentController.vnpayReturn);

router.use(authMiddleware, branchContextMiddleware);

router.post('/checkout', roleMiddleware(['admin', 'branch_manager', 'employee']), checkoutRules, paymentController.checkout);

module.exports = router;

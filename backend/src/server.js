require('dotenv').config();
// Báo lỗi ra ngoài (Sentry) — tắt hẳn nếu không đặt SENTRY_DSN. Khởi tạo trước mọi thứ để bắt cả lỗi lúc nạp module.
const { initSentry, captureServerError, flushSentry } = require('./utils/sentry');
initSentry();
const logger = require('./utils/logger');
const { errorFields } = require('./utils/logger');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { sequelize } = require('./models');
const authRoutes = require('./routes/authRoutes');
const errorHandler = require('./middleware/errorHandler');
const requestContextMiddleware = require('./middleware/requestContextMiddleware');
const accessLog = require('./middleware/accessLog');
const OnlineOrderService = require('./services/OnlineOrderService');
const SalesOrderService = require('./services/SalesOrderService');
const BookingService = require('./services/BookingService');
const NotificationService = require('./services/NotificationService');
const AuthService = require('./services/AuthService');
const { resolveCorsOrigin, resolveTrustProxy, resolveBuildVersion } = require('./utils/serverConfig');
const { createFrontendHandlers } = require('./utils/frontendStatic');
const { securityHeaders, apiNoStore } = require('./utils/securityHeaders');
const { getCompetitionConfig } = require('./integrations/competition/config');
const { createGatewayRouter } = require('./integrations/competition/gateway');
const { getFeeService } = require('./integrations/competition/feeInstance');
const feeHooks = require('./integrations/competition/feeHooks');
const { createDispatcher } = require('./integrations/competition/dispatcher');
const { createCompetitionWebhookRouter } = require('./routes/competitionWebhookRoutes');
const { getAssistantConfig } = require('./integrations/assistant/config');
const { createAssistantGatewayRouter } = require('./integrations/assistant/gateway');
const AuditService = require('./services/AuditService');

// Tích hợp competition-service (plan 23): không đặt biến COMPETITION_* → tắt hẳn; đặt dở dang thì dừng ngay ở đây
// (cùng tinh thần jwt secrets) thay vì chạy nửa vời.
const competition = getCompetitionConfig();

const app = express();

// Số proxy đứng trước Express — không đặt thì rate limit đếm theo IP của proxy
// (xem utils/serverConfig.js).
app.set('trust proxy', resolveTrustProxy());
app.disable('x-powered-by');

// Header bảo mật cho MỌI response (JSON, file tĩnh, 404, lỗi) — R9; no-store cho API — R10 (kế hoạch 35).
app.use(securityHeaders);
app.use('/api/v1', apiNoStore);

app.use(cors({
  origin: resolveCorsOrigin(),
  credentials: true,
  // Cho phép frontend đọc tên file khi tải báo cáo Excel/PDF
  exposedHeaders: ['Content-Disposition']
}));
// Webhook của competition-service tự giữ rawBody để kiểm chữ ký — phải đứng trước express.json() toàn cục.
app.use('/api/v1/integrations/competition', createCompetitionWebhookRouter({
  config: competition,
  sequelize,
  models: require('./models'),
  record: AuditService.record
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestContextMiddleware);
// Một dòng log JSON cho mỗi request API (đường dẫn không query, mã, thời gian, id người dùng).
app.use(accessLog);

// Health Check Endpoints
// `version` = 7 ký tự đầu của commit đang chạy, để sau khi deploy biết chắc bản
// mới đã lên hay Render còn phục vụ bản cũ — đọc một lần lúc khởi động vì nó
// không đổi trong vòng đời tiến trình (xem utils/serverConfig.js).
const buildVersion = resolveBuildVersion();
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date(), version: buildVersion }));
// `ip` là IP của chính người gọi như server nhìn thấy — dùng để kiểm
// TRUST_PROXY_HOPS trên môi trường thật (phải ra IP của bạn, không phải của proxy).
app.get('/api/v1/health', (req, res) => res.json({ status: 'ok', time: new Date(), version: buildVersion, ip: req.ip }));

// Sơ đồ mặt bằng sân theo chi nhánh: file JSON tĩnh, cập nhật bằng cách sửa
// file trực tiếp (không qua DB) — chỉ chứa toạ độ hình học, không dữ liệu
// nhạy cảm nên không cần auth.
app.use('/static/layouts', express.static(path.join(__dirname, '../public/layouts')));

// Swagger UI — tài liệu API tương tác tại /api-docs.
//
// Trang này phơi TOÀN BỘ bề mặt API (112 endpoint kèm body mẫu), nên ở
// production phải bật có ý thức bằng ENABLE_API_DOCS=true; mặc định tắt.
// Dev/test luôn bật vì đó là chỗ nó có ích.
//
// Spec là file sinh tự động từ Postman collection — xem scripts/collection-to-openapi.js.
const apiDocsEnabled = process.env.NODE_ENV !== 'production' || process.env.ENABLE_API_DOCS === 'true';
if (apiDocsEnabled) {
  const swaggerUi = require('swagger-ui-express');
  const YAML = require('yamljs');
  const specPath = path.join(__dirname, 'docs', 'openapi.yaml');

  if (fs.existsSync(specPath)) {
    const swaggerDocument = YAML.load(specPath);
    app.use(
      '/api-docs',
      swaggerUi.serve,
      swaggerUi.setup(swaggerDocument, {
        customSiteTitle: 'Badminton Digital API',
        swaggerOptions: {
          // Mặc định Swagger UI bung hết mọi tag; 23 nhóm mở sẵn thì không đọc nổi.
          docExpansion: 'none',
          // Giữ token sau khi F5 — đỡ phải Authorize lại mỗi lần đổi trang.
          persistAuthorization: true,
          filter: true,
          // Gắn anchor theo tag/operation vào URL để gửi link thẳng tới một endpoint.
          deepLinking: true,
          displayRequestDuration: true
        }
      })
    );
    // Cho công cụ khác (sinh SDK, import Postman/Insomnia) tải spec thô.
    app.get('/api-docs.json', (req, res) => res.json(swaggerDocument));
  } else {
    logger.warn('Chưa có src/docs/openapi.yaml — chạy `npm run docs:build` để sinh. Bỏ qua /api-docs.');
  }
}

// Register API Routes
// Trang chủ công khai: chỉ đọc danh mục sân và khung giờ trống, không cần đăng nhập
app.use('/api/v1/public', require('./routes/publicRoutes'));

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/courts', require('./routes/courtRoutes'));
app.use('/api/v1/realtime', require('./routes/realtimeRoutes'));
app.use('/api/v1/bookings', require('./routes/bookingRoutes'));
app.use('/api/v1/notifications', require('./routes/notificationRoutes'));
app.use('/api/v1/accessories', require('./routes/accessoryRoutes'));
app.use('/api/v1/suppliers', require('./routes/supplierRoutes'));
app.use('/api/v1/goods-receipts', require('./routes/goodsReceiptRoutes'));
app.use('/api/v1/inventory', require('./routes/inventoryRoutes'));
app.use('/api/v1/product-categories', require('./routes/productCategoryRoutes'));
app.use('/api/v1/products', require('./routes/productRoutes'));
app.use('/api/v1/vouchers', require('./routes/voucherRoutes'));
app.use('/api/v1/sales-orders', require('./routes/salesOrderRoutes'));
// Đơn khách tự đặt trên web — cùng bảng sales_orders, khác đường vào và khác quyền
app.use('/api/v1/my-orders', require('./routes/myOrderRoutes'));
app.use('/api/v1/competition-fees', require('./routes/competitionFeeRoutes'));
app.use('/api/v1/branches', require('./routes/branchRoutes'));
app.use('/api/v1/sessions', require('./routes/sessionRoutes'));
app.use('/api/v1/customers', require('./routes/customerRoutes'));
app.use('/api/v1/employees', require('./routes/employeeRoutes'));
app.use('/api/v1/payments', require('./routes/paymentRoutes'));
app.use('/api/v1/invoices', require('./routes/invoiceRoutes'));
app.use('/api/v1/activity-logs', require('./routes/activityLogRoutes'));
app.use('/api/v1/audit', require('./routes/auditRoutes'));
app.use('/api/v1/inbox', require('./routes/inboxRoutes'));
app.use('/api/v1/reports', require('./routes/reportRoutes'));
app.use('/api/v1/settings', require('./routes/settingRoutes'));
// Cổng nối tới competition-service (tắt → 503 COMPETITION_DISABLED, phần còn lại của app không bị ảnh hưởng)
app.use('/api/v1/competition', createGatewayRouter({ config: competition, feeService: competition.enabled ? getFeeService() : null }));
// Cổng nối tới assistant-service — trợ lý ảo (kế hoạch 77). Tắt / sai cấu hình / service chết → chỉ trợ lý báo tạm ngưng.
app.use('/api/v1/assistant', createAssistantGatewayRouter({ config: getAssistantConfig(), logger }));

// Image 1 container (Render): backend phục vụ luôn bản build frontend, cùng
// origin với API. Không đặt FRONTEND_DIST_DIR (dev, cụm compose) thì bỏ qua.
const frontend = createFrontendHandlers(process.env.FRONTEND_DIST_DIR);
if (frontend) {
  app.use(frontend.staticFiles);
  app.use(frontend.spaFallback);
}

// Route không khớp bất kỳ mount nào ở trên — trả đúng envelope chuẩn thay
// vì để Express tự render trang lỗi HTML mặc định.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    message: 'Không tìm thấy endpoint.',
    errors: null
  });
});

// Centralized Error Handling Middleware
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

// Verify Database Connection before listening
sequelize.authenticate()
  .then(() => {
    logger.info('Đã kết nối MySQL.');
  })
  .catch(err => {
    logger.error({ ...errorFields(err) }, 'Không kết nối được MySQL — kiểm tra dịch vụ MySQL (đã bật chưa, đúng host/port/user/mật khẩu trong backend/.env chưa).');
    captureServerError(err, { kind: 'db-connect' });
  });

app.listen(PORT, () => {
  logger.info({ port: Number(PORT) }, 'Badminton Digital Management API đang chạy');
});

// Đơn online chọn chuyển khoản mà quá 30 phút không thanh toán thì tự huỷ,
// trả hàng về kệ — quét mỗi 5 phút là đủ nhặt kịp (khách chờ tối đa ~35 phút,
// không cần chính xác tới giây). Không chạy khi test require trực tiếp từng
// service/route — chỉ chạy khi chính server.js này được khởi động.
// Cùng nhịp đó: đơn tại quầy bỏ dở quá 6 giờ (tab đóng, máy tắt giữa lúc quét
// hàng) được huỷ để hàng về lại kho (FE-02).
// Mỗi tác vụ nền lỗi riêng: ghi log có cấu trúc + báo Sentry (nếu bật) mà không làm các tác vụ còn lại ngừng chạy.
const runJob = (name, job) => job().catch((err) => {
  logger.error({ job: name, ...errorFields(err) }, 'Tác vụ nền lỗi');
  captureServerError(err, { kind: `job:${name}` });
});

setInterval(() => {
  runJob('expireStalePendingOrders', () => OnlineOrderService.expireStalePendingOrders());
  runJob('releaseAbandonedPosOrders', () => SalesOrderService.releaseAbandonedPosOrders());
  // Lịch đặt sân chờ duyệt quá hạn của khách (báo cáo 40, F3b) — xem BookingService.expireStalePendingBookings.
  runJob('expireStalePendingBookings', () => BookingService.expireStalePendingBookings());
  // Nhắc khách trước giờ chơi (kế hoạch 51) — theo `notification_policy.reminderMinutes`.
  runJob('sendDueReminders', () => NotificationService.sendDueReminders());
  // Dọn phiên đăng nhập bỏ quên (không dùng > 8 ngày) — kế hoạch 50, B2.
  runJob('purgeExpiredSessions', () => AuthService.purgeExpiredSessions());
  // Dọn thông báo cũ của khách (đã đọc > 30 ngày, mọi thông báo > 90 ngày) — kế hoạch 43.
  runJob('purgeOldNotifications', () => NotificationService.purgeOld());
  // Lệ phí thi đấu online (kế hoạch 59): đóng khoản quá hạn, thử lại xác nhận chỗ cho khoản đã trả.
  if (competition.enabled) runJob('competitionFeeSweep', () => getFeeService().sweep());
}, 5 * 60 * 1000);

// Gửi sự kiện khách (gộp / xoá / đổi tên) sang competition-service — chỉ khi đã cấu hình.
if (competition.enabled) {
  feeHooks.register(getFeeService());
  createDispatcher({ config: competition, sequelize, model: require('./models').IntegrationOutbox }).start();
  logger.info({ serviceUrl: competition.serviceUrl }, 'Tích hợp competition-service đã bật');
}

// Lỗi không ai bắt: ghi log + báo Sentry rồi THOÁT như hành vi mặc định của Node (không để tiến trình sống tiếp ở trạng thái
// không rõ). Không đăng ký khi test để jest không bị dừng và không cộng dồn listener.
if (process.env.NODE_ENV !== 'test') {
  const dieWith = (err, kind) => {
    logger.fatal({ kind, ...errorFields(err instanceof Error ? err : new Error(String(err))) }, 'Lỗi không bắt được — thoát tiến trình');
    captureServerError(err instanceof Error ? err : new Error(String(err)), { kind });
    flushSentry(2000).finally(() => process.exit(1));
  };
  process.on('uncaughtException', (err) => dieWith(err, 'uncaughtException'));
  process.on('unhandledRejection', (reason) => dieWith(reason, 'unhandledRejection'));
}

module.exports = app;

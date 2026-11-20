'use strict';

/**
 * Báo lỗi lên Sentry (kế hoạch 57, M3). TẮT mặc định: không đặt `SENTRY_DSN` thì không nạp SDK, không mở kết nối,
 * không đổi hành vi nào của ứng dụng.
 *
 *   SENTRY_DSN          địa chỉ nhận lỗi của dự án Sentry (gói miễn phí đủ dùng)
 *   SENTRY_ENVIRONMENT  nhãn môi trường (mặc định NODE_ENV)
 *
 * Chỉ gửi lỗi MÁY CHỦ (5xx, uncaughtException, unhandledRejection) — lỗi 4xx là lỗi của người gọi, không phải sự cố.
 * Mọi sự kiện đi qua `scrubEvent` (utils/sentryScrub.js) trước khi rời máy: không body, không query, không header, không IP.
 * Không bật tracing/performance (tracesSampleRate 0, tự bỏ OpenTelemetry) — chỉ để thấy lỗi, không thêm chi phí mỗi request.
 */

const { scrubEvent, scrubBreadcrumb } = require('./sentryScrub');
const logger = require('./logger');

let Sentry = null;

const isEnabled = () => Sentry !== null;

/** Gọi MỘT lần, càng sớm càng tốt (đầu server.js). Trả true nếu đã bật. */
const initSentry = (env = process.env) => {
  const dsn = String(env.SENTRY_DSN || '').trim();
  if (!dsn || Sentry) return isEnabled();
  try {
    // require trong hàm: bản không có DSN không nạp @sentry/node (khởi động nhanh hơn, không có hook nào chạy).
    Sentry = require('@sentry/node');
    Sentry.init({
      dsn,
      environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development',
      release: env.GIT_COMMIT || env.RENDER_GIT_COMMIT || undefined,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      skipOpenTelemetrySetup: true,
      // Danh sách tối thiểu thay cho mặc định (mặc định kéo theo cả bộ đo http/express/mysql — không cần).
      defaultIntegrations: false,
      integrations: [Sentry.dedupeIntegration(), Sentry.linkedErrorsIntegration()],
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb)
    });
    return true;
  } catch (err) {
    // Sentry hỏng không được làm sập ứng dụng.
    Sentry = null;
    logger.error({ errMessage: err.message }, 'Không khởi tạo được Sentry — tiếp tục không báo lỗi ra ngoài');
    return false;
  }
};

/** Báo một lỗi máy chủ kèm ngữ cảnh an toàn (mã request, route, id số). Không làm gì khi Sentry tắt. */
const captureServerError = (err, context = {}) => {
  if (!Sentry) return;
  try {
    Sentry.withScope((scope) => {
      if (context.requestId) scope.setTag('requestId', context.requestId);
      if (context.method && context.path) scope.setTag('route', `${context.method} ${context.path}`);
      if (context.userId !== undefined && context.userId !== null) scope.setUser({ id: String(context.userId) });
      if (context.branchId) scope.setTag('branchId', String(context.branchId));
      if (context.kind) scope.setTag('kind', context.kind);
      Sentry.captureException(err);
    });
  } catch (sentryErr) {
    logger.warn({ errMessage: sentryErr.message }, 'Sentry.captureException lỗi');
  }
};

/** Chờ gửi nốt sự kiện đang treo trước khi thoát tiến trình. */
const flushSentry = async (timeoutMs = 2000) => {
  if (!Sentry) return true;
  try {
    return await Sentry.flush(timeoutMs);
  } catch {
    return false;
  }
};

module.exports = { initSentry, captureServerError, flushSentry, isEnabled };

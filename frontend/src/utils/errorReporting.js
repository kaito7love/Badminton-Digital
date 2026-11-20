// Báo lỗi trình duyệt lên Sentry (kế hoạch 57, M3). TẮT mặc định: không đặt VITE_SENTRY_DSN lúc build thì SDK không được
// tải (nạp động, nên bundle chính không nặng thêm) và không có kết nối nào được mở.
//
// Chỉ gửi lỗi chưa ai bắt (window.onerror / unhandledrejection) và lỗi render do ErrorBoundary bắt — KHÔNG gắn breadcrumb
// (nhấp chuột, gọi API, console): chúng mang đường dẫn, nội dung ô nhập, tên người dùng. Mọi sự kiện qua `scrubFrontendEvent`.
// Khi bật, backend phải cho phép origin ingest trong CSP: `CSP_CONNECT_EXTRA=https://o123.ingest.sentry.io` (và docker/nginx.conf).

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+84|\b0)\d{8,10}\b/g;
const JWT = /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g;
const BEARER = /\bBearer\s+[\w.~+/=-]{8,}/gi;
const LONG_SECRET = /\b[A-Fa-f0-9]{32,}\b/g;

// Bản sao có chủ ý của backend/src/utils/sentryScrub.js (hai build riêng, không chung module) — sửa một nơi thì sửa nơi kia.
export const maskText = (value) => {
  if (typeof value !== 'string') return value;
  return value.replace(JWT, '[token]').replace(BEARER, 'Bearer [token]').replace(EMAIL, '[email]').replace(PHONE, '[sdt]').replace(LONG_SECRET, '[secret]');
};

export const stripQuery = (url) => (typeof url === 'string' ? url.split('#')[0].split('?')[0] : url);

export function scrubFrontendEvent(event) {
  if (!event) return event;
  const out = { ...event };
  delete out.server_name;
  delete out.breadcrumbs;
  out.message = maskText(out.message);
  if (out.exception?.values) {
    out.exception = { ...out.exception, values: out.exception.values.map((v) => ({ ...v, value: maskText(v.value) })) };
  }
  // Chỉ giữ đường dẫn trang (không query — link đặt lại mật khẩu mang ?token=, kết quả VNPay mang chữ ký), không header/cookie.
  if (out.request) out.request = out.request.url ? { url: stripQuery(out.request.url) } : {};
  out.user = out.user && out.user.id !== undefined ? { id: String(out.user.id) } : undefined;
  if (out.extra) out.extra = Object.fromEntries(Object.entries(out.extra).map(([k, v]) => [k, typeof v === 'string' ? maskText(v) : '[bỏ]']));
  if (out.contexts) out.contexts = Object.fromEntries(Object.entries(out.contexts).filter(([k]) => ['browser', 'react', 'trace'].includes(k)));
  return out;
}

/** Lỗi không đáng báo: tải chunk thất bại sau deploy (ErrorBoundary đã hướng dẫn tải lại), nhiễu của trình duyệt/tiện ích. */
export function isIgnorableError(error) {
  const message = String(error?.message || error || '');
  return (
    error?.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|error loading dynamically imported module|Loading chunk .* failed/i.test(message) ||
    /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/i.test(message) ||
    /^Script error\.?$/i.test(message)
  );
}

let sdk = null;

/** Gọi một lần ở main.jsx. Trả true nếu đã bật. Không bao giờ ném lỗi: báo lỗi hỏng không được làm hỏng trang. */
export async function initErrorReporting(env = import.meta.env) {
  const dsn = String(env?.VITE_SENTRY_DSN || '').trim();
  if (!dsn || sdk) return sdk !== null;
  try {
    const Sentry = await import('@sentry/react');
    Sentry.init({
      dsn,
      environment: env.VITE_SENTRY_ENVIRONMENT || env.MODE || 'production',
      release: env.VITE_RELEASE || undefined,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      // Chỉ bắt lỗi toàn cục + chuỗi lỗi lồng nhau; không breadcrumb, không đo hiệu năng, không replay.
      defaultIntegrations: false,
      integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration(), Sentry.linkedErrorsIntegration()],
      beforeSend: (event, hint) => (isIgnorableError(hint?.originalException) ? null : scrubFrontendEvent(event))
    });
    sdk = Sentry;
    return true;
  } catch {
    sdk = null;
    return false;
  }
}

/** Lỗi render do ErrorBoundary bắt (không tới window.onerror nên SDK không tự thấy). */
export function reportRenderError(error, info) {
  if (!sdk || isIgnorableError(error)) return;
  try {
    sdk.captureException(error, { contexts: { react: { componentStack: String(info?.componentStack || '').slice(0, 2000) } } });
  } catch {
    // nuốt: báo lỗi hỏng không được gây thêm lỗi
  }
}

export const isErrorReportingEnabled = () => sdk !== null;

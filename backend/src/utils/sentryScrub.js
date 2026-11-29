'use strict';

/**
 * Lọc dữ liệu cá nhân khỏi sự kiện gửi lên Sentry (kế hoạch 57, M3). Hàm THUẦN để test không cần mạng.
 *
 * Nguyên tắc: Sentry là dịch vụ bên ngoài — thứ gì lọt lên đó coi như đã công bố. Nên chỉ giữ thứ đủ để sửa lỗi:
 * loại lỗi, thông báo (đã che email/SĐT/token), stack, route, mã request, id người dùng (số, không tên/email).
 * KHÔNG gửi: body, query string (SSE mang access token ở `?token=`), header, cookie, IP, tên máy.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// SĐT Việt Nam: 0xxxxxxxxx (10–11 số) hoặc +84xxxxxxxxx
const PHONE = /(?:\+84|\b0)\d{8,10}\b/g;
const JWT = /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g;
const BEARER = /\bBearer\s+[\w.~+/=-]{8,}/gi;
// Chuỗi hex/base64url dài (refresh token, secret, chữ ký) — 32 ký tự trở lên liền nhau
const LONG_SECRET = /\b[A-Fa-f0-9]{32,}\b/g;

const maskText = (value) => {
  if (typeof value !== 'string') return value;
  return value
    .replace(JWT, '[token]')
    .replace(BEARER, 'Bearer [token]')
    .replace(EMAIL, '[email]')
    .replace(PHONE, '[sdt]')
    .replace(LONG_SECRET, '[secret]');
};

/** Bỏ query string và fragment: `/a?token=x#y` → `/a`. Chuỗi không phải URL giữ nguyên. */
const stripQuery = (url) => (typeof url === 'string' ? url.split('#')[0].split('?')[0] : url);

const scrubBreadcrumb = (breadcrumb) => {
  if (!breadcrumb) return breadcrumb;
  const out = { ...breadcrumb, message: maskText(breadcrumb.message) };
  // Breadcrumb http/fetch/xhr mang URL (có query) và đôi khi cả body: chỉ giữ phương thức + đường dẫn + mã trạng thái.
  if (breadcrumb.data) {
    const { url, method, status_code: statusCode } = breadcrumb.data;
    out.data = { ...(url ? { url: stripQuery(url) } : {}), ...(method ? { method } : {}), ...(statusCode ? { status_code: statusCode } : {}) };
  }
  return out;
};

const scrubException = (exception) => {
  if (!exception?.values) return exception;
  return { ...exception, values: exception.values.map((v) => ({ ...v, value: maskText(v.value) })) };
};

/** Trả sự kiện đã lọc. Không bao giờ trả null: lọc xong vẫn gửi để không mất cảnh báo lỗi. */
const scrubEvent = (event) => {
  if (!event) return event;
  const out = { ...event };
  delete out.server_name;
  out.message = maskText(out.message);
  out.exception = scrubException(out.exception);
  // Chỉ giữ method + URL không query; không body, không header, không cookie, không IP.
  if (out.request) {
    out.request = {
      ...(out.request.method ? { method: out.request.method } : {}),
      ...(out.request.url ? { url: stripQuery(out.request.url) } : {})
    };
  }
  // Chỉ id số — không email, tên, IP, username.
  if (out.user) out.user = out.user.id !== undefined ? { id: String(out.user.id) } : undefined;
  if (out.breadcrumbs) {
    const crumbs = Array.isArray(out.breadcrumbs) ? out.breadcrumbs : out.breadcrumbs.values;
    const cleaned = (crumbs || []).map(scrubBreadcrumb);
    out.breadcrumbs = Array.isArray(out.breadcrumbs) ? cleaned : { ...out.breadcrumbs, values: cleaned };
  }
  if (out.extra) out.extra = Object.fromEntries(Object.entries(out.extra).map(([k, v]) => [k, typeof v === 'string' ? maskText(v) : '[bỏ]']));
  if (out.contexts) {
    // `culture`, `device`, `os`... không cần để sửa lỗi nghiệp vụ; giữ runtime (phiên bản Node) và app.
    const keep = ['runtime', 'app', 'trace'];
    out.contexts = Object.fromEntries(Object.entries(out.contexts).filter(([k]) => keep.includes(k)));
  }
  return out;
};

module.exports = { maskText, stripQuery, scrubEvent, scrubBreadcrumb };

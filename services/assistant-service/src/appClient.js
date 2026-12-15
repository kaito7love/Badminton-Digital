// Gọi lại API của app chính bằng CHÍNH access token của người đang chat (kế hoạch 77 §2): app chính tự kiểm vai trò,
// chi nhánh, validator như khi người đó bấm trên giao diện — trợ lý không bao giờ biết nhiều hơn người dùng.
// Token chỉ dùng trong request này: không lưu, không ghi log.

class AppCallError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'AppCallError';
    this.status = status;
    this.code = code;
  }
}

const createAppClient = ({ baseUrl, timeoutMs, fetchImpl = (...a) => fetch(...a) }) => ({
  /**
   * GET /api/v1<path>. `ctx` = { authorization, branchId, requestId }.
   * `branchId` (tuỳ chọn) đè chi nhánh của request — app chính trả 403 nếu người dùng không được vào chi nhánh đó.
   */
  async get(ctx, path, query = {}, { branchId } = {}) {
    const url = new URL(`${baseUrl}/api/v1${path}`);
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    const headers = { Authorization: ctx.authorization, Accept: 'application/json', 'X-Assistant-Request': '1' };
    const branch = branchId || ctx.branchId;
    if (branch) headers['X-Branch-Id'] = String(branch);
    if (ctx.requestId) headers['X-Request-Id'] = ctx.requestId;

    let res;
    try {
      res = await fetchImpl(url, { method: 'GET', headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const timedOut = err && err.name === 'TimeoutError';
      throw new AppCallError(timedOut ? 'Hệ thống phản hồi quá chậm.' : 'Không kết nối được hệ thống.', { status: 503 });
    }
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (!res.ok || !body || body.success === false) {
      const message = (body && body.message) || `Hệ thống trả lỗi ${res.status}.`;
      throw new AppCallError(message, { status: res.status, code: body && body.code });
    }
    return { data: body.data, meta: body.meta };
  }
});

module.exports = { createAppClient, AppCallError };

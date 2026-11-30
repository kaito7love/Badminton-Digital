// Gọi assistant-service: timeout + ngắt mạch (chép khuôn integrations/competition/client.js).
// Một lượt chat có thể gọi model vài lần + gọi lại app chính → timeout dài hơn competition (45 giây).
// Chỉ lỗi mạng / timeout / 502 / 503 / 504 tính là "service hỏng"; 429 (hết lượt) và 4xx không làm ngắt mạch.

class AssistantUnavailableError extends Error {
  constructor(message, statusCode = 503) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'ASSISTANT_UNAVAILABLE';
  }
}

const createAssistantClient = ({
  fetchImpl = (...args) => fetch(...args),
  now = Date.now,
  timeoutMs = 45000,
  failureThreshold = 5,
  openMs = 30000,
  logger = console
} = {}) => {
  let failures = 0;
  let openUntil = 0;

  const fail = () => {
    failures += 1;
    if (failures >= failureThreshold) {
      openUntil = now() + openMs;
      failures = 0;
      logger.warn(`[assistant] Ngắt mạch ${openMs / 1000} giây: service lỗi liên tiếp.`);
    }
  };

  const request = async ({ url, method, headers, body, signal }) => {
    if (now() < openUntil) throw new AssistantUnavailableError('Trợ lý đang tạm ngưng, thử lại sau ít phút.');
    const signals = [AbortSignal.timeout(timeoutMs)];
    if (signal) signals.push(signal);
    let res;
    try {
      res = await fetchImpl(url, { method, headers, body, signal: AbortSignal.any(signals) });
    } catch (err) {
      if (signal && signal.aborted) throw err;
      fail();
      const timedOut = err && err.name === 'TimeoutError';
      throw new AssistantUnavailableError(timedOut ? 'Trợ lý phản hồi quá chậm.' : 'Không kết nối được trợ lý.', timedOut ? 504 : 503);
    }
    if ([502, 503, 504].includes(res.status)) fail();
    else failures = 0;
    return res;
  };

  return { request, state: () => ({ open: now() < openUntil, failures }) };
};

module.exports = { createAssistantClient, AssistantUnavailableError };

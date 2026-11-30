// Cấu hình cổng nối assistant-service (kế hoạch 77). Hàm thuần (nhận `env`, `logger`) để test được.
//
// Khác competition (kế hoạch 77 Q1): cấu hình thiếu / sai KHÔNG làm app chính từ chối khởi động — trợ lý không giữ dữ liệu
// nghiệp vụ nào, nên chỉ tắt trợ lý và ghi cảnh báo:
//  - không đặt biến nào        → TẮT, im lặng: /api/v1/assistant/chat trả 503 ASSISTANT_DISABLED;
//  - đặt đủ và hợp lệ          → BẬT;
//  - đặt dở dang / sai         → TẮT + một dòng cảnh báo lúc khởi động (nói rõ thiếu gì).

const MIN_SECRET_LENGTH = 32;
const REQUIRED = ['ASSISTANT_SERVICE_URL', 'ASSISTANT_SHARED_SECRET'];

const clean = (value) => String(value ?? '').trim();

const loadAssistantConfig = (env = process.env, logger = null) => {
  const present = REQUIRED.filter((name) => clean(env[name]));
  if (present.length === 0) return { enabled: false };

  const problems = REQUIRED.filter((name) => !clean(env[name])).map((name) => `thiếu ${name}`);
  const url = clean(env.ASSISTANT_SERVICE_URL);
  if (url) {
    try {
      const u = new URL(url);
      if (!['http:', 'https:'].includes(u.protocol)) problems.push('ASSISTANT_SERVICE_URL không phải http(s)');
    } catch {
      problems.push('ASSISTANT_SERVICE_URL không phải URL hợp lệ');
    }
  }
  const secret = clean(env.ASSISTANT_SHARED_SECRET);
  if (secret && secret.length < MIN_SECRET_LENGTH) problems.push(`ASSISTANT_SHARED_SECRET ngắn hơn ${MIN_SECRET_LENGTH} ký tự`);

  if (problems.length) {
    if (logger) logger.warn({ problems }, 'Cấu hình trợ lý ảo không hợp lệ — tắt trợ lý, phần còn lại của app chạy bình thường');
    return { enabled: false, misconfigured: true, problems };
  }
  return { enabled: true, serviceUrl: url.replace(/\/+$/, ''), sharedSecret: secret };
};

let cached;
const getAssistantConfig = () => {
  if (!cached) cached = loadAssistantConfig(process.env, require('../../utils/logger'));
  return cached;
};

module.exports = { loadAssistantConfig, getAssistantConfig, MIN_SECRET_LENGTH };

// Đọc + kiểm tra cấu hình một lần lúc khởi động (kế hoạch 77). Sai là ném lỗi ngay: service không chạy nửa vời.
// App chính KHÔNG phụ thuộc vào service này — service chết hay từ chối khởi động thì gateway chỉ báo "trợ lý tạm ngưng".

const MIN_SECRET_LENGTH = 32;
const PROVIDERS = ['gemini', 'fake'];

class ConfigError extends Error {}

const parseIntEnv = (env, name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new ConfigError(`${name} phải là số nguyên trong [${min}, ${max}]`);
  return n;
};

const parseBool = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes'].includes(String(value).toLowerCase());
};

const loadConfig = (env = process.env) => {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  const provider = (env.AI_PROVIDER || 'gemini').toLowerCase();
  if (!PROVIDERS.includes(provider)) throw new ConfigError(`AI_PROVIDER phải là một trong: ${PROVIDERS.join(', ')}`);
  // Adapter giả chỉ dùng cho test / chạy thử giao diện — không bao giờ ở production.
  if (provider === 'fake' && isProduction) throw new ConfigError('AI_PROVIDER=fake không được dùng ở production');
  const apiKey = env.AI_API_KEY || '';
  const model = env.AI_MODEL || '';
  if (provider !== 'fake') {
    if (!apiKey) throw new ConfigError('Thiếu AI_API_KEY (khoá API của nhà cung cấp AI)');
    if (!model) throw new ConfigError('Thiếu AI_MODEL (tên model, xem trong trang của nhà cung cấp)');
  }

  const sharedSecret = env.ASSISTANT_SHARED_SECRET || '';
  if (sharedSecret.length < MIN_SECRET_LENGTH) {
    throw new ConfigError(`ASSISTANT_SHARED_SECRET phải dài ≥ ${MIN_SECRET_LENGTH} ký tự (cùng giá trị với app chính)`);
  }

  const appBaseUrl = env.APP_BASE_URL || 'http://127.0.0.1:5000';
  try {
    const u = new URL(appBaseUrl);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('giao thức');
  } catch {
    throw new ConfigError('APP_BASE_URL không phải URL http(s) hợp lệ');
  }

  return {
    env: nodeEnv,
    isProduction,
    serviceName: 'assistant-service',
    version: require('../package.json').version,
    http: {
      host: env.HOST || '127.0.0.1',
      port: parseIntEnv(env, 'PORT', 5110, { min: 0, max: 65535 })
    },
    log: { level: env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info') },
    ai: {
      provider,
      apiKey,
      model,
      timeoutMs: parseIntEnv(env, 'AI_TIMEOUT_MS', 20000, { min: 1000, max: 120000 })
    },
    sharedSecret,
    app: {
      baseUrl: appBaseUrl.replace(/\/+$/, ''),
      timeoutMs: parseIntEnv(env, 'APP_TIMEOUT_MS', 8000, { min: 500, max: 60000 })
    },
    limits: {
      // Một lượt hỏi gọi model nhiều lần (mỗi lần gọi công cụ thêm một lần) — trần ngày đếm LẦN GỌI MODEL.
      dailyModelCalls: parseIntEnv(env, 'ASSISTANT_DAILY_REQUEST_LIMIT', 200, { min: 1 }),
      userMessagesPerDay: parseIntEnv(env, 'ASSISTANT_USER_DAILY_LIMIT', 100, { min: 1 }),
      maxToolSteps: parseIntEnv(env, 'ASSISTANT_MAX_TOOL_STEPS', 5, { min: 1, max: 10 }),
      maxMessageChars: 1000,
      maxHistoryTurns: 10,
      maxHistoryChars: 24000
    },
    timezone: env.ASSISTANT_TZ || 'Asia/Ho_Chi_Minh',
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: parseIntEnv(env, 'DB_PORT', 3306, { min: 1, max: 65535 }),
      name: env.DB_NAME || 'assistant_service',
      user: env.DB_USER || 'root',
      password: env.DB_PASSWORD || '',
      ssl: parseBool(env.DB_SSL, false),
      sslCa: env.DB_SSL_CA || null
    }
  };
};

module.exports = { loadConfig, ConfigError, MIN_SECRET_LENGTH };

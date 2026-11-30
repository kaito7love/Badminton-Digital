const pino = require('pino');

// Log JSON (cùng kiểu app chính). Không bao giờ ghi token / secret / khoá API; nội dung chat không được đưa vào log.
const createLogger = (config) =>
  pino({
    level: config.log.level,
    base: { service: config.serviceName, version: config.version },
    redact: ['req.headers.authorization', '*.authorization', '*.secret', '*.apiKey', '*.password', '*.token']
  });

module.exports = { createLogger };

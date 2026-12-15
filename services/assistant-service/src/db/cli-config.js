// Cấu hình cho sequelize-cli (npm run migrate). Chỉ cần phần db — không đòi khoá AI để chạy migration.
require('dotenv').config();
const { buildSequelizeOptions } = require('./sequelize');

const env = process.env;
const db = {
  host: env.DB_HOST || '127.0.0.1',
  port: Number(env.DB_PORT || 3306),
  ssl: ['1', 'true', 'yes'].includes(String(env.DB_SSL || '').toLowerCase()),
  sslCa: env.DB_SSL_CA || null
};
const common = {
  username: env.DB_USER || 'root',
  password: env.DB_PASSWORD || '',
  database: env.DB_NAME || 'assistant_service',
  ...buildSequelizeOptions(db),
  migrationStorageTableName: 'SequelizeMeta'
};

module.exports = { development: common, test: common, production: common };

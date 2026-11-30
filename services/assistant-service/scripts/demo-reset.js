'use strict';

/**
 * Đưa DB của trợ lý trong bản demo công khai về trạng thái cài mới: XOÁ MỌI BẢNG → `db:migrate` (kế hoạch 77).
 * DB này chỉ có bộ đếm lượt, không có dữ liệu demo nào để seed. Chạy trong .github/workflows/demo-reset.yml, sau DB chính
 * và DB thi đấu; bỏ qua nếu chưa có secret ASSISTANT_DB_NAME.
 *
 *   DEMO_RESET_CONFIRM=<tên DB> DB_HOST=... DB_NAME=... DB_SSL=true DB_SSL_CA=... node scripts/demo-reset.js
 *
 * Chặn chạy nhầm: DEMO_RESET_CONFIRM phải bằng đúng tên DB sắp bị xoá (cùng rào chắn như hai script reset kia).
 */
require('dotenv').config();
const path = require('path');
const { spawnSync } = require('child_process');
const { createSequelize } = require('../src/db/sequelize');

const SERVICE_DIR = path.join(__dirname, '..');

/** Lỗi cấu hình, rỗng là chạy được. Hàm thuần để test. */
const findResetProblems = (env) => {
  const problems = [];
  if (!env.DB_NAME) problems.push('Chưa cấu hình tên DB (DB_NAME).');
  else if (env.DEMO_RESET_CONFIRM !== env.DB_NAME) problems.push(`DEMO_RESET_CONFIRM phải bằng đúng tên DB sẽ bị xoá sạch ("${env.DB_NAME}").`);
  return problems;
};

const main = async () => {
  const env = process.env;
  const problems = findResetProblems(env);
  if (problems.length) {
    console.error(`[assistant demo-reset] Từ chối chạy:\n - ${problems.join('\n - ')}`);
    process.exit(1);
  }
  const sequelize = createSequelize({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    name: env.DB_NAME,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    ssl: ['1', 'true', 'yes'].includes(String(env.DB_SSL || '').toLowerCase()),
    sslCa: env.DB_SSL_CA || null
  });
  const [tables] = await sequelize.query('SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()');
  for (const { t } of tables) await sequelize.query(`DROP TABLE IF EXISTS \`${t}\``);
  await sequelize.close();
  console.log(`[assistant demo-reset] Đã xoá ${tables.length} bảng, chạy migration…`);
  const r = spawnSync(process.execPath, [require.resolve('sequelize-cli/lib/sequelize'), 'db:migrate'], { cwd: SERVICE_DIR, stdio: 'inherit', env });
  if (r.status !== 0) process.exit(r.status || 1);
  console.log('[assistant demo-reset] Xong.');
};

if (require.main === module) {
  main().catch((err) => {
    console.error(`[assistant demo-reset] Lỗi: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { findResetProblems };

// Chờ MySQL nhận kết nối (tối đa ~60 giây) trước khi migrate — như competition-service.
require('dotenv').config();
const mysql = require('mysql2/promise');
const { sslOptions } = require('../src/db/sequelize');

(async () => {
  const env = process.env;
  const db = {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    name: env.DB_NAME || 'assistant_service',
    ssl: ['1', 'true', 'yes'].includes(String(env.DB_SSL || '').toLowerCase()),
    sslCa: env.DB_SSL_CA || null
  };
  const ssl = sslOptions(db);
  for (let i = 1; i <= 30; i += 1) {
    try {
      const conn = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password, database: db.name, ssl });
      await conn.end();
      console.log(`[wait-for-db] DB ${db.name} sẵn sàng`);
      return;
    } catch (err) {
      console.log(`[wait-for-db] lần ${i}: ${err.code || err.message} — thử lại sau 2 giây`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('[wait-for-db] Hết thời gian chờ DB');
  process.exit(1);
})();

'use strict';

// Phần có tác dụng phụ của sao lưu/khôi phục (kế hoạch 57, M2): tìm mysqldump/mysql, tệp mật khẩu tạm, nối DB để đếm dòng.
// Logic thuần nằm ở ./backupLib.js (có test).

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { buildSslOptions, decodeCa } = require('../../src/config/dbSsl');
const { buildDefaultsFile } = require('./backupLib');

/** Thư mục chứa client MySQL trên Windows khi chưa có trong PATH (cài mặc định của MySQL Server). */
const windowsFallbackDirs = () => {
  const root = process.env.ProgramFiles || 'C:\\Program Files';
  const base = path.join(root, 'MySQL');
  try {
    return fs.readdirSync(base).filter((n) => /^MySQL Server/.test(n)).sort().reverse().map((n) => path.join(base, n, 'bin'));
  } catch {
    return [];
  }
};

/** `MYSQLDUMP_BIN` / `MYSQL_BIN` nếu đặt; không thì tên lệnh trong PATH; trên Windows thử thư mục cài mặc định. */
const findBin = (name) => {
  const envKey = name === 'mysqldump' ? 'MYSQLDUMP_BIN' : 'MYSQL_BIN';
  if (process.env[envKey]) return process.env[envKey];
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of [...dirs, ...(process.platform === 'win32' ? windowsFallbackDirs() : [])]) {
    const candidate = path.join(dir, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Không tìm thấy "${name}". Cài MySQL client hoặc đặt ${envKey}=<đường dẫn đầy đủ>.`);
};

const connectionFromEnv = (env = process.env) => ({
  host: env.DB_HOST || '127.0.0.1',
  port: Number(env.DB_PORT) || 3306,
  user: env.DB_USER || 'root',
  password: env.DB_PASSWORD || ''
});

/**
 * Chạy `fn({ defaultsFile, caFile, ssl })` với tệp mật khẩu tạm (0600) và tệp CA tạm; xoá cả hai khi xong, kể cả khi lỗi.
 * `DB_SSL_CA` nhận PEM / base64 / đường dẫn tệp, giống ứng dụng.
 */
const withClientFiles = async (connection, fn, env = process.env) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-mysql-'));
  try {
    const defaultsFile = path.join(dir, `my-${crypto.randomBytes(4).toString('hex')}.cnf`);
    fs.writeFileSync(defaultsFile, buildDefaultsFile(connection), { mode: 0o600 });
    const ssl = String(env.DB_SSL || '').trim().toLowerCase() === 'true';
    let caFile = null;
    if (ssl && env.DB_SSL_CA && String(env.DB_SSL_CA).trim()) {
      const raw = String(env.DB_SSL_CA).trim();
      if (!raw.includes('\n') && !raw.includes('BEGIN') && fs.existsSync(raw)) caFile = raw;
      else {
        caFile = path.join(dir, 'ca.pem');
        fs.writeFileSync(caFile, decodeCa(raw), { mode: 0o600 });
      }
    }
    return await fn({ defaultsFile, caFile, ssl });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const openConnection = (connection, database = undefined, env = process.env) => mysql.createConnection({
  ...connection,
  ...(database ? { database } : {}),
  ssl: buildSslOptions(env) || undefined,
  timezone: '+00:00'
});

/** Số dòng chính xác từng bảng (không tính view). */
const countRows = async (conn, database) => {
  const [tables] = await conn.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? AND table_type = ? ORDER BY table_name', [database, 'BASE TABLE']);
  const counts = {};
  for (const { name } of tables) {
    const [[row]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${database}\`.\`${String(name).replace(/`/g, '')}\``);
    counts[name] = Number(row.n);
  }
  return counts;
};

module.exports = { findBin, connectionFromEnv, withClientFiles, openConnection, countRows };

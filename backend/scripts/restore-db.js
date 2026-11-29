'use strict';

/**
 * Khôi phục một tệp sao lưu vào MỘT DB đích do bạn nêu tường minh (kế hoạch 57, M2).
 *
 *   node scripts/restore-db.js <tệp.sql.gz> --into <tên_db_đích> [--replace] [--no-verify]
 *   RESTORE_CONFIRM=<tên_db_đích>   bắt buộc khi đích đã có bảng (kèm --replace: xoá sạch các bảng đó trước)
 *
 * An toàn: không bao giờ tự chọn DB đích; DB đích đã có dữ liệu thì từ chối trừ khi có CẢ `--replace` và RESTORE_CONFIRM đúng tên.
 * Tạo DB đích nếu chưa có. Sau khi nạp, so số dòng từng bảng với manifest cạnh tệp (nếu có): lệch là thoát mã 2.
 * Có thi đấu: khôi phục DB chính và DB thi đấu từ cùng một lần sao lưu (hai tệp cùng thời điểm).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { restoreArgs, safeDbName, diffRowCounts } = require('./lib/backupLib');
const { findBin, connectionFromEnv, withClientFiles, openConnection, countRows } = require('./lib/mysqlTools');

const parseArgs = (argv) => {
  const out = { file: null, into: null, replace: false, verify: true };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--into') { out.into = argv[i + 1]; i += 1; }
    else if (a === '--replace') out.replace = true;
    else if (a === '--no-verify') out.verify = false;
    else if (!a.startsWith('--') && !out.file) out.file = a;
    else throw new Error(`Đối số không hiểu: ${a}`);
  }
  return out;
};

const load = ({ bin, args, file }) => new Promise((resolve, reject) => {
  const child = spawn(bin, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d.toString(); });
  child.on('error', reject);
  child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`mysql thoát với mã ${code}: ${stderr.trim().slice(0, 500)}`))));
  const src = fs.createReadStream(file).on('error', reject);
  const gunzip = zlib.createGunzip().on('error', reject);
  child.stdin.on('error', () => {}); // mysql đóng sớm khi lỗi SQL — lỗi thật nằm ở stderr/mã thoát
  src.pipe(gunzip).pipe(child.stdin);
});

(async () => {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file || !args.into) throw new Error('Cách dùng: node scripts/restore-db.js <tệp.sql.gz> --into <tên_db_đích> [--replace] [--no-verify]');
  if (!safeDbName(args.into)) throw new Error(`Tên DB đích không hợp lệ: "${args.into}"`);
  if (!fs.existsSync(args.file)) throw new Error(`Không thấy tệp: ${args.file}`);

  const connection = connectionFromEnv();
  const admin = await openConnection(connection);
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${args.into}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const [tables] = await admin.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ?', [args.into]);
    if (tables.length > 0) {
      if (!args.replace) throw new Error(`DB "${args.into}" đã có ${tables.length} bảng. Khôi phục vào DB trống, hoặc thêm --replace (kèm RESTORE_CONFIRM=${args.into}) để xoá sạch rồi nạp.`);
      if (process.env.RESTORE_CONFIRM !== args.into) throw new Error(`--replace sẽ XOÁ ${tables.length} bảng của "${args.into}". Đặt RESTORE_CONFIRM=${args.into} để xác nhận.`);
      await admin.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const { name } of tables) await admin.query(`DROP TABLE IF EXISTS \`${args.into}\`.\`${String(name).replace(/`/g, '')}\``);
      await admin.query('SET FOREIGN_KEY_CHECKS = 1');
      console.log(`Đã xoá ${tables.length} bảng cũ của "${args.into}".`);
    }
  } finally {
    await admin.end();
  }

  const started = Date.now();
  await withClientFiles(connection, ({ defaultsFile, caFile, ssl }) => load({ bin: findBin('mysql'), args: restoreArgs({ defaultsFile, database: args.into, ssl, caFile }), file: args.file }));
  console.log(`✓ Đã nạp ${path.basename(args.file)} vào "${args.into}" sau ${((Date.now() - started) / 1000).toFixed(1)} giây.`);

  const manifestFile = `${args.file}.manifest.json`;
  if (args.verify && fs.existsSync(manifestFile)) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    const conn = await openConnection(connection, args.into);
    let actual;
    try { actual = await countRows(conn, args.into); } finally { await conn.end(); }
    const diffs = diffRowCounts(manifest.tables, actual);
    if (diffs.length) {
      console.error(`✗ Số dòng KHÁC bản gốc ở ${diffs.length} bảng:`);
      diffs.forEach((d) => console.error(`  ${d.table}: gốc ${d.expected} → sau khôi phục ${d.actual}`));
      process.exit(2);
    }
    console.log(`✓ Khớp số dòng ${Object.keys(actual).length}/${manifest.tableCount} bảng (${manifest.rows} dòng) với manifest.`);
  } else if (args.verify) {
    console.log('(Không có manifest cạnh tệp — bỏ qua bước so số dòng.)');
  }
})().catch((err) => {
  console.error(`✗ Khôi phục thất bại: ${err.message}`);
  process.exit(1);
});

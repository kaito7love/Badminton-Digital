'use strict';

/**
 * Sao lưu MySQL (kế hoạch 57, M2). Mỗi DB một tệp `<db>_<yyyyMMdd-HHmmss>.sql.gz` + `.manifest.json` (số dòng từng bảng, sha256, kích thước).
 * Có bật thi đấu thì sao lưu luôn DB `COMPETITION_DB_NAME` NGAY SAU DB chính (hai DB phải khôi phục cùng nhau).
 *
 *   cd backend && BACKUP_DIR=/duong/dan/ngoai/may npm run backup
 *   biến: DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME [COMPETITION_DB_NAME] [DB_SSL DB_SSL_CA] BACKUP_DIR (mặc định ./backups) BACKUP_KEEP (mặc định 14)
 *
 * Mật khẩu không ra dòng lệnh. Một bản chỉ được coi là xong khi dump kết thúc bằng "-- Dump completed" (không bị cắt) —
 * tệp dở dang ghi ra `.part` rồi bị xoá, không bao giờ nằm lẫn với bản tốt. Dùng `--single-transaction`: không khoá bảng,
 * nhưng số dòng trong manifest đếm SAU khi dump nên chỉ khớp tuyệt đối khi lúc đó không có ai ghi (diễn tập khôi phục: dừng ghi trước).
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { dumpArgs, backupFileName, selectToPrune, databasesToBackup } = require('./lib/backupLib');
const { runDump } = require('./lib/dumpRunner');
const { findBin, connectionFromEnv, withClientFiles, openConnection, countRows } = require('./lib/mysqlTools');

(async () => {
  const dir = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
  const keep = Number(process.env.BACKUP_KEEP) || 14;
  fs.mkdirSync(dir, { recursive: true });
  const databases = databasesToBackup(process.env);
  const connection = connectionFromEnv();
  const bin = findBin('mysqldump');
  const startedAt = new Date();

  await withClientFiles(connection, async ({ defaultsFile, caFile, ssl }) => {
    for (const database of databases) {
      const file = backupFileName(database, new Date());
      const outFile = path.join(dir, file);
      const info = await runDump({ bin, args: dumpArgs({ defaultsFile, database, ssl, caFile }), outFile });
      const conn = await openConnection(connection, database);
      let tables;
      try { tables = await countRows(conn, database); } finally { await conn.end(); }
      const rows = Object.values(tables).reduce((a, b) => a + b, 0);
      const manifest = { database, file, createdAt: new Date().toISOString(), ...info, tables, tableCount: Object.keys(tables).length, rows };
      fs.writeFileSync(`${outFile}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
      console.log(`✓ ${database}: ${file} (${(info.bytes / 1024).toFixed(0)} KB, ${manifest.tableCount} bảng, ${rows} dòng)`);
    }
  });

  const doomed = selectToPrune(fs.readdirSync(dir), keep);
  for (const name of doomed) {
    fs.rmSync(path.join(dir, name), { force: true });
    fs.rmSync(path.join(dir, `${name}.manifest.json`), { force: true });
  }
  if (doomed.length) console.log(`Đã xoá ${doomed.length} bản cũ (giữ ${keep} bản mới nhất mỗi DB).`);
  console.log(`Xong sau ${((Date.now() - startedAt.getTime()) / 1000).toFixed(1)} giây → ${dir}`);
})().catch((err) => {
  console.error(`✗ Sao lưu thất bại: ${err.message}`);
  process.exit(1);
});

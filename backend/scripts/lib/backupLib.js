'use strict';

/**
 * Phần THUẦN của sao lưu/khôi phục MySQL (kế hoạch 57, M2) — không chạy lệnh nào, không đọc DB: dựng đối số cho
 * `mysqldump`/`mysql`, đặt tên tệp, chọn bản cũ để xoá, so số dòng. Test ở tests/backupLib.test.js.
 *
 * Mật khẩu KHÔNG bao giờ ra dòng lệnh (hiện trong danh sách tiến trình): script ghi một tệp `--defaults-extra-file`
 * tạm quyền 0600 rồi xoá ngay sau khi chạy xong — `buildDefaultsFile` chỉ dựng nội dung.
 */

const DUMP_END_MARKER = '-- Dump completed';
const BACKUP_NAME = /^(.+)_(\d{8}-\d{6})\.sql\.gz$/;

/** Nội dung `--defaults-extra-file` cho client MySQL. Giá trị được bọc nháy kép, thoát `\` và `"`. */
const buildDefaultsFile = ({ host, port, user, password }) => {
  const q = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const lines = ['[client]', `host=${q(host)}`, `port=${Number(port)}`, `user=${q(user)}`];
  if (password) lines.push(`password=${q(password)}`);
  return `${lines.join('\n')}\n`;
};

/** Cờ TLS cho client MySQL khi DB_SSL=true; luôn kiểm chứng chứng chỉ (VERIFY_CA, hoặc REQUIRED nếu chưa có CA tin cậy riêng). */
const sslArgs = ({ ssl, caFile }) => {
  if (!ssl) return [];
  return caFile ? ['--ssl-mode=VERIFY_CA', `--ssl-ca=${caFile}`] : ['--ssl-mode=VERIFY_IDENTITY'];
};

/**
 * Đối số `mysqldump`: một giao dịch nhất quán (không khoá bảng khi đang chạy), kèm thủ tục/trigger/sự kiện,
 * không đòi quyền PROCESS (managed MySQL như Aiven không cấp), không ghi GTID (restore vào máy khác không vướng).
 */
const dumpArgs = ({ defaultsFile, database, ssl, caFile }) => [
  `--defaults-extra-file=${defaultsFile}`,
  '--single-transaction',
  '--routines',
  '--triggers',
  '--events',
  '--no-tablespaces',
  '--set-gtid-purged=OFF',
  '--default-character-set=utf8mb4',
  ...sslArgs({ ssl, caFile }),
  database
];

/** Đối số `mysql` để nạp lại; `database` rỗng = để tệp dump tự chọn (không dùng — luôn truyền DB đích tường minh). */
const restoreArgs = ({ defaultsFile, database, ssl, caFile }) => [
  `--defaults-extra-file=${defaultsFile}`,
  '--default-character-set=utf8mb4',
  ...sslArgs({ ssl, caFile }),
  database
];

const pad = (n) => String(n).padStart(2, '0');
/** `yyyyMMdd-HHmmss` theo UTC — tên tệp không phụ thuộc múi giờ máy. */
const stamp = (date) => `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;

const safeDbName = (name) => /^[A-Za-z0-9_]{1,64}$/.test(String(name || ''));
const backupFileName = (database, date) => {
  if (!safeDbName(database)) throw new Error(`Tên DB không hợp lệ: "${database}"`);
  return `${database}_${stamp(date)}.sql.gz`;
};

/** Tách `{ database, stamp }` từ tên tệp; null nếu không phải tệp sao lưu của mình. */
const parseBackupName = (fileName) => {
  const m = BACKUP_NAME.exec(fileName);
  return m ? { database: m[1], stamp: m[2] } : null;
};

/**
 * Các tệp phải xoá để mỗi DB giữ `keep` bản mới nhất (tính theo dấu thời gian trong tên). Tệp lạ trong thư mục không bao giờ bị chọn.
 */
const selectToPrune = (fileNames, keep) => {
  const keepCount = Math.max(1, Math.floor(Number(keep) || 0));
  const byDb = new Map();
  for (const name of fileNames) {
    const parsed = parseBackupName(name);
    if (!parsed) continue;
    if (!byDb.has(parsed.database)) byDb.set(parsed.database, []);
    byDb.get(parsed.database).push({ name, stamp: parsed.stamp });
  }
  const doomed = [];
  for (const list of byDb.values()) {
    list.sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));
    doomed.push(...list.slice(keepCount).map((x) => x.name));
  }
  return doomed.sort();
};

/** Tệp dump đủ không: mysqldump luôn kết thúc bằng dòng "-- Dump completed on …"; bị cắt giữa chừng thì không có. */
const isCompleteDump = (tailText) => String(tailText || '').includes(DUMP_END_MARKER);

/** So số dòng từng bảng giữa bản gốc (manifest) và DB vừa khôi phục. Trả danh sách khác biệt (rỗng = khớp). */
const diffRowCounts = (expected, actual) => {
  const diffs = [];
  for (const table of Object.keys(expected).sort()) {
    if (!(table in actual)) diffs.push({ table, expected: expected[table], actual: null });
    else if (Number(actual[table]) !== Number(expected[table])) diffs.push({ table, expected: expected[table], actual: actual[table] });
  }
  for (const table of Object.keys(actual).sort()) {
    if (!(table in expected)) diffs.push({ table, expected: null, actual: actual[table] });
  }
  return diffs;
};

/** Danh sách DB cần sao lưu: DB chính + DB thi đấu (nếu bật) — hai DB phải sao lưu và khôi phục CÙNG NHAU. */
const databasesToBackup = (env) => {
  const names = [env.DB_NAME || 'badminton_digital_management'];
  if (env.COMPETITION_DB_NAME && String(env.COMPETITION_DB_NAME).trim()) names.push(String(env.COMPETITION_DB_NAME).trim());
  const bad = names.find((n) => !safeDbName(n));
  if (bad) throw new Error(`Tên DB không hợp lệ: "${bad}"`);
  return [...new Set(names)];
};

module.exports = { DUMP_END_MARKER, buildDefaultsFile, sslArgs, dumpArgs, restoreArgs, stamp, backupFileName, parseBackupName, selectToPrune, isCompleteDump, diffRowCounts, databasesToBackup, safeDbName };

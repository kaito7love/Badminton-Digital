const { buildDefaultsFile, dumpArgs, restoreArgs, backupFileName, parseBackupName, selectToPrune, isCompleteDump, diffRowCounts, databasesToBackup, stamp } = require('../scripts/lib/backupLib');

describe('backupLib: tệp mật khẩu và đối số lệnh', () => {
  test('mật khẩu nằm trong tệp, bọc nháy kép và thoát ký tự đặc biệt; không có mật khẩu thì không có dòng password', () => {
    const text = buildDefaultsFile({ host: 'db.example', port: 3306, user: 'root', password: 'a"b\\c#d' });
    expect(text).toBe('[client]\nhost="db.example"\nport=3306\nuser="root"\npassword="a\\"b\\\\c#d"\n');
    expect(buildDefaultsFile({ host: 'h', port: '3307', user: 'u', password: '' })).not.toMatch(/password/);
  });

  test('đối số mysqldump không chứa mật khẩu; có cờ nhất quán + TLS khi bật', () => {
    const args = dumpArgs({ defaultsFile: '/tmp/x.cnf', database: 'bd', ssl: true, caFile: '/tmp/ca.pem' });
    expect(args[0]).toBe('--defaults-extra-file=/tmp/x.cnf');
    expect(args).toEqual(expect.arrayContaining(['--single-transaction', '--routines', '--triggers', '--events', '--no-tablespaces', '--set-gtid-purged=OFF', '--ssl-mode=VERIFY_CA', '--ssl-ca=/tmp/ca.pem']));
    expect(args[args.length - 1]).toBe('bd');
    expect(args.some((x) => /^(-p|--password)/i.test(x))).toBe(false);
  });

  test('không bật TLS thì không có cờ ssl; bật mà chưa có CA riêng vẫn kiểm chứng (VERIFY_IDENTITY)', () => {
    expect(dumpArgs({ defaultsFile: 'f', database: 'd', ssl: false }).join(' ')).not.toMatch(/ssl/);
    expect(restoreArgs({ defaultsFile: 'f', database: 'd', ssl: true })).toContain('--ssl-mode=VERIFY_IDENTITY');
    expect(restoreArgs({ defaultsFile: 'f', database: 'target' }).pop()).toBe('target');
  });
});

describe('backupLib: đặt tên và dọn bản cũ', () => {
  test('tên tệp theo UTC; tên DB lạ bị từ chối (không để chèn đường dẫn/lệnh)', () => {
    expect(stamp(new Date('2026-11-20T16:05:09Z'))).toBe('20261120-160509');
    expect(backupFileName('bd_prod', new Date('2026-11-20T16:05:09Z'))).toBe('bd_prod_20261120-160509.sql.gz');
    for (const bad of ['', 'a b', '../x', 'x;drop', 'a`b', 'x'.repeat(65)]) expect(() => backupFileName(bad, new Date())).toThrow();
  });

  test('parseBackupName đọc lại đúng, tệp lạ → null', () => {
    expect(parseBackupName('bd_prod_20261120-160509.sql.gz')).toEqual({ database: 'bd_prod', stamp: '20261120-160509' });
    expect(parseBackupName('bd_prod_20261120-160509.sql.gz.manifest.json')).toBeNull();
    expect(parseBackupName('ghi-chu.txt')).toBeNull();
  });

  test('giữ N bản mới nhất MỖI DB, không đụng tệp lạ, không đụng manifest/part', () => {
    const files = [
      'bd_20261101-010000.sql.gz', 'bd_20261102-010000.sql.gz', 'bd_20261103-010000.sql.gz', 'bd_20261104-010000.sql.gz',
      'comp_20261101-010000.sql.gz', 'comp_20261104-010000.sql.gz',
      'ghi-chu.txt', 'bd_20261105-010000.sql.gz.part', 'bd_20261101-010000.sql.gz.manifest.json'
    ];
    expect(selectToPrune(files, 2)).toEqual(['bd_20261101-010000.sql.gz', 'bd_20261102-010000.sql.gz']);
    expect(selectToPrune(files, 14)).toEqual([]);
  });

  test('keep không hợp lệ không bao giờ xoá hết: tối thiểu giữ 1 bản', () => {
    const files = ['bd_20261101-010000.sql.gz', 'bd_20261102-010000.sql.gz'];
    expect(selectToPrune(files, 0)).toEqual(['bd_20261101-010000.sql.gz']);
    expect(selectToPrune(files, undefined)).toEqual(['bd_20261101-010000.sql.gz']);
    expect(selectToPrune(files, -3)).toEqual(['bd_20261101-010000.sql.gz']);
  });
});

describe('backupLib: kiểm tra bản dump và số dòng', () => {
  test('dump đủ kết thúc bằng "-- Dump completed", bị cắt thì không', () => {
    expect(isCompleteDump('...INSERT...;\n-- Dump completed on 2026-11-20 23:59:00\n')).toBe(true);
    expect(isCompleteDump('...INSERT INTO `bookings` VALUES (1,2,')).toBe(false);
    expect(isCompleteDump('')).toBe(false);
    expect(isCompleteDump(undefined)).toBe(false);
  });

  test('diffRowCounts: khớp → rỗng; lệch, thiếu bảng, thừa bảng đều được báo', () => {
    expect(diffRowCounts({ a: 1, b: 2 }, { a: 1, b: 2 })).toEqual([]);
    expect(diffRowCounts({ a: 1, b: 2, c: 3 }, { a: 1, b: 5, d: 9 })).toEqual([
      { table: 'b', expected: 2, actual: 5 },
      { table: 'c', expected: 3, actual: null },
      { table: 'd', expected: null, actual: 9 }
    ]);
    expect(diffRowCounts({ a: 0 }, { a: '0' })).toEqual([]);
  });

  test('databasesToBackup: DB chính + DB thi đấu nếu có, không trùng, tên lạ bị từ chối', () => {
    expect(databasesToBackup({ DB_NAME: 'bd' })).toEqual(['bd']);
    expect(databasesToBackup({ DB_NAME: 'bd', COMPETITION_DB_NAME: 'comp' })).toEqual(['bd', 'comp']);
    expect(databasesToBackup({ DB_NAME: 'bd', COMPETITION_DB_NAME: 'bd' })).toEqual(['bd']);
    expect(databasesToBackup({ DB_NAME: 'bd', COMPETITION_DB_NAME: '  ' })).toEqual(['bd']);
    expect(() => databasesToBackup({ DB_NAME: 'bd; DROP', COMPETITION_DB_NAME: 'x' })).toThrow();
  });
});

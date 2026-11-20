const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { runDump } = require('../scripts/lib/dumpRunner');

// "Máy dump giả": chạy bằng chính Node, in ra thứ ta muốn và thoát với mã ta muốn.
const fake = (script) => ({ bin: process.execPath, args: ['-e', script] });
let dir;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-dump-test-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

const GOOD = 'process.stdout.write("-- MySQL dump\\nCREATE TABLE t (id int);\\nINSERT INTO t VALUES (1);\\n-- Dump completed on 2026-11-20\\n")';

describe('runDump', () => {
  test('dump đủ → tệp .gz đọc lại đúng nội dung, sha256 khớp tệp, không còn .part', async () => {
    const outFile = path.join(dir, 'bd_20261120-010000.sql.gz');
    const info = await runDump({ ...fake(GOOD), outFile });
    expect(fs.existsSync(`${outFile}.part`)).toBe(false);
    expect(zlib.gunzipSync(fs.readFileSync(outFile)).toString()).toContain('CREATE TABLE t');
    expect(info.bytes).toBe(fs.statSync(outFile).size);
    expect(info.sha256).toBe(crypto.createHash('sha256').update(fs.readFileSync(outFile)).digest('hex'));
  });

  test('dump bị cắt giữa chừng nhưng lệnh vẫn thoát 0 → bị từ chối, không để lại tệp nào', async () => {
    const outFile = path.join(dir, 'bd_20261120-010000.sql.gz');
    await expect(runDump({ ...fake('process.stdout.write("CREATE TABLE t (id int);\\nINSERT INTO t VALUES (1,")'), outFile })).rejects.toThrow(/bị cắt/);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('lệnh thoát mã khác 0 → lỗi kèm stderr, không để lại tệp nào (kể cả khi có in "Dump completed")', async () => {
    const outFile = path.join(dir, 'bd_20261120-010000.sql.gz');
    await expect(runDump({ ...fake(`${GOOD}; console.error("Access denied"); process.exit(2)`), outFile })).rejects.toThrow(/mã 2.*Access denied/);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('không chạy được lệnh (không có mysqldump) → lỗi, không để lại .part', async () => {
    const outFile = path.join(dir, 'bd_20261120-010000.sql.gz');
    await expect(runDump({ bin: path.join(dir, 'khong-co-lenh'), args: [], outFile })).rejects.toThrow();
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('bản tốt có sẵn không bị đè khi lần sao lưu sau lỗi', async () => {
    const outFile = path.join(dir, 'bd_20261120-010000.sql.gz');
    await runDump({ ...fake(GOOD), outFile });
    const before = fs.readFileSync(outFile);
    await expect(runDump({ ...fake('process.exit(3)'), outFile })).rejects.toThrow();
    expect(fs.readFileSync(outFile).equals(before)).toBe(true);
  });
});

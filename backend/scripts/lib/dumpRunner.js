'use strict';

// Chạy một lệnh dump (mysqldump) → nén gzip → ghi `<outFile>.part` → đổi tên thành `outFile` CHỈ KHI dump đủ (kế hoạch 57, M2).
// Tách khỏi backup-db.js để test được bằng một "máy dump giả" (xem tests/dumpRunner.test.js) mà không cần MySQL.

const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { isCompleteDump } = require('./backupLib');

const TAIL_BYTES = 4096;

/** `{ bytes, sha256 }` khi thành công; ném lỗi (và không để lại tệp nào) khi lệnh lỗi, thoát khác 0 hoặc dump bị cắt. */
const runDump = ({ bin, args, outFile }) => new Promise((resolve, reject) => {
  const partFile = `${outFile}.part`;
  const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const gzip = zlib.createGzip({ level: 6 });
  const out = fs.createWriteStream(partFile);
  const hash = crypto.createHash('sha256');
  let tail = '';
  let stderr = '';
  let exitCode = null;
  let finished = false;
  let failed = false;
  let outClosed = false;
  out.on('close', () => { outClosed = true; });

  child.stderr.on('data', (d) => { stderr += d.toString(); });
  child.stdout.on('data', (d) => { tail = (tail + d.toString('utf8')).slice(-TAIL_BYTES); });
  gzip.on('data', (d) => hash.update(d));
  child.stdout.pipe(gzip).pipe(out);

  // Windows không xoá được tệp còn mở: đóng luồng ghi trước rồi mới xoá `.part`.
  const fail = (err) => {
    if (failed) return;
    failed = true;
    child.kill();
    const cleanup = () => {
      fs.rmSync(partFile, { force: true });
      reject(err);
    };
    // Luồng có thể đã tự đóng (sau 'finish'): đừng chờ một sự kiện 'close' sẽ không bao giờ tới nữa.
    if (outClosed) cleanup();
    else {
      out.once('close', cleanup);
      out.destroy();
    }
  };

  // Đăng ký 'close' ngay từ đầu: tiến trình có thể đóng TRƯỚC khi luồng ghi tệp báo 'finish' (đăng ký muộn thì lỡ sự kiện,
  // promise treo mãi và Node thoát im lặng). Chỉ chốt kết quả khi CẢ HAI đã xong.
  const settle = () => {
    if (failed || exitCode === null || !finished) return;
    if (exitCode !== 0) return fail(new Error(`mysqldump thoát với mã ${exitCode}: ${stderr.trim().slice(0, 500)}`));
    if (!isCompleteDump(tail)) return fail(new Error('Tệp dump bị cắt (thiếu dòng "-- Dump completed") — bản này bị bỏ.'));
    fs.renameSync(partFile, outFile);
    return resolve({ bytes: fs.statSync(outFile).size, sha256: hash.digest('hex') });
  };
  child.on('error', fail);
  out.on('error', fail);
  child.on('close', (code) => { exitCode = code; settle(); });
  out.on('finish', () => { finished = true; settle(); });
});

module.exports = { runDump };

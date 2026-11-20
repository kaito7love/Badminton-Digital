// M3 (kế hoạch 57): log có cấu trúc + báo lỗi Sentry — chạy server THẬT (node src/server.js), gây lỗi THẬT, xem log và sự kiện tới nơi.
// Không cần tài khoản Sentry: một "ingest giả" (http) đứng làm Sentry. Thử:
//   A. server khoẻ + DSN: log truy cập JSON (200 info, 401 warn), KHÔNG có sự kiện Sentry (4xx không phải sự cố)
//   B. server nối DB sai mật khẩu + DSN: request thật ra 500 → log error có stack + requestId; Sentry nhận đúng 1 sự kiện cùng requestId, đã lọc
//   C. server khoẻ, KHÔNG DSN: không có kết nối nào tới ingest (tắt thật sự)
// Chạy trong thư mục backend:  node ../docs/05-extra/02-remediation/57-anh/m3-log-sentry-luong-that.js   (DB bd_b2_test đã seed, MySQL chạy)
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const BACKEND = process.cwd();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { at: new Date().toISOString(), cac_ca: {} };

const startIngest = () => new Promise((resolve) => {
  const received = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { received.push({ url: req.url, body: Buffer.concat(chunks).toString('utf8') }); res.writeHead(200); res.end('{}'); });
  });
  server.listen(0, '127.0.0.1', () => resolve({ server, received, port: server.address().port }));
});

const startBackend = async ({ port, env }) => {
  const child = spawn(process.execPath, ['src/server.js'], { cwd: BACKEND, env: { ...process.env, PORT: String(port), NODE_ENV: 'production', DB_NAME: 'bd_b2_test', LOG_LEVEL: 'info', TRUST_PROXY_HOPS: '0', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = [];
  let buf = '';
  const onData = (d) => { buf += d.toString(); const parts = buf.split('\n'); buf = parts.pop(); lines.push(...parts.filter(Boolean)); };
  child.stdout.on('data', onData); child.stderr.on('data', onData);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/v1/health`); break; } catch { await sleep(500); } }
  return { child, lines, stop: async () => { child.kill(); await sleep(300); } };
};

const parseJson = (lines) => lines.map((l) => { try { return JSON.parse(l); } catch { return null; } });

(async () => {
  const ingest = await startIngest();
  const dsn = `http://publickey@127.0.0.1:${ingest.port}/7`;
  const secretEmail = 'khach.bi.mat@example.com';

  // ===== A: server khoẻ + DSN =====
  {
    const before = ingest.received.length;
    const srv = await startBackend({ port: 5091, env: { SENTRY_DSN: dsn } });
    const ok = await fetch('http://127.0.0.1:5091/api/v1/public/branches?token=BI-MAT-TREN-QUERY');
    const bad = await fetch('http://127.0.0.1:5091/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: secretEmail, password: 'MatKhau-Sai-Rat-Bi-Mat' }) });
    await sleep(1200);
    const rows = parseJson(srv.lines);
    const access = rows.filter((r) => r?.msg === 'request');
    log.cac_ca.A_khoe_co_dsn = {
      moiDongLaJson: rows.every(Boolean),
      truyCap200: access.find((r) => r.status === 200 && r.path === '/api/v1/public/branches'),
      truyCap401: access.find((r) => r.status === 401),
      requestIdKhopHeader: access.find((r) => r.status === 200)?.requestId === ok.headers.get('x-request-id') && access.find((r) => r.status === 401)?.requestId === bad.headers.get('x-request-id'),
      khongLogQuery: !srv.lines.join('\n').includes('BI-MAT-TREN-QUERY'),
      khongLogEmailHayMatKhau: !srv.lines.join('\n').includes(secretEmail) && !srv.lines.join('\n').includes('MatKhau-Sai-Rat-Bi-Mat'),
      suKienSentryNhan: ingest.received.length - before
    };
    await srv.stop();
  }

  // ===== B: DB sai mật khẩu → 500 thật =====
  {
    const before = ingest.received.length;
    const srv = await startBackend({ port: 5092, env: { SENTRY_DSN: dsn, SENTRY_ENVIRONMENT: 'chung-minh', DB_PASSWORD: 'sai-mat-khau-co-y', GIT_COMMIT: 'deadbeefcafe' } });
    const res = await fetch('http://127.0.0.1:5092/api/v1/public/branches?token=BI-MAT-TREN-QUERY', { headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.abcdefghijklmnop' } });
    const requestId = res.headers.get('x-request-id');
    for (let i = 0; i < 30 && ingest.received.length === before; i++) await sleep(300);
    await sleep(500);
    const rows = parseJson(srv.lines);
    const err = rows.find((r) => r?.level === 'error' && r.msg === 'Lỗi máy chủ');
    const text = ingest.received.slice(before).map((r) => r.body).join('\n');
    const allLog = srv.lines.join('\n');
    log.cac_ca.B_db_hong_500 = {
      trangThaiHttp: res.status,
      thongBaoChoKhach: (await res.json()).message,
      logLoi: err && { level: err.level, msg: err.msg, status: err.status, path: err.path, requestId: err.requestId, errName: err.errName, coStack: Boolean(err.stack) },
      logKhongQueryKhongToken: !allLog.includes('BI-MAT-TREN-QUERY') && !allLog.includes('eyJhbGciOiJIUzI1NiJ9'),
      logKetNoiDbLoi: rows.some((r) => r?.level === 'error' && /Không kết nối được MySQL/.test(r.msg)),
      sentry: {
        soRequestToiIngest: ingest.received.length - before,
        // Mỗi request là một envelope; liệt kê loại mục trong đó + thông báo lỗi (đã lọc) để thấy 3 request là gì.
        cacSuKien: ingest.received.slice(before).map((r) => {
          const itemTypes = r.body.split(String.fromCharCode(10)).filter((l) => l.startsWith('{"type"')).map((l) => JSON.parse(l).type);
          const ev = r.body.split(String.fromCharCode(10)).map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((o) => o?.exception);
          return { loaiMuc: itemTypes, loi: ev?.exception?.values?.[0]?.type, tag: ev?.tags?.kind };
        }),
        duongDan: ingest.received[before]?.url,
        coRequestIdDungTrongSuKien: Boolean(requestId) && text.includes(requestId),
        coTagRoute: text.includes('GET /api/v1/public/branches'),
        coMoiTruong: text.includes('chung-minh'),
        coBanPhatHanh: text.includes('deadbeefcafe'),
        khongCoQuery: !text.includes('BI-MAT-TREN-QUERY'),
        khongCoToken: !text.includes('eyJhbGciOiJIUzI1NiJ9'),
        khongCoMatKhauDb: !text.includes('sai-mat-khau-co-y')
      }
    };
    await srv.stop();
  }

  // ===== C: khoẻ, không DSN =====
  {
    const before = ingest.received.length;
    const srv = await startBackend({ port: 5093, env: { SENTRY_DSN: '' } });
    await fetch('http://127.0.0.1:5093/api/v1/public/branches');
    await sleep(800);
    log.cac_ca.C_khong_dsn = { suKienSentryNhan: ingest.received.length - before, moiDongLaJson: parseJson(srv.lines).every(Boolean), coDongTruyCap: parseJson(srv.lines).some((r) => r?.msg === 'request') };
    await srv.stop();
  }

  ingest.server.close();
  fs.writeFileSync(path.join(__dirname, 'm3-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

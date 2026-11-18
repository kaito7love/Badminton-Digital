// Dựng trang so sánh TRƯỚC / SAU (một tệp HTML tự chứa, ảnh nhúng base64) từ ảnh + log do chup-truoc-sau.js sinh ra.
// Chạy: node dung-trang-so-sanh.js  → ghi ../54-truoc-sau.html
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const b64 = (f) => `data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
const truoc = JSON.parse(fs.readFileSync(path.join(dir, 'truoc-log.json'), 'utf8'));
const sau = JSON.parse(fs.readFileSync(path.join(dir, 'sau-log.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const pairs = [
  {
    title: 'B1 — Lỗi trong hộp thoại: alert() → toast',
    note: 'Cùng thao tác: mở "Thêm mã giảm giá", gửi form trống. Trước: trình duyệt bật hộp thoại alert() chặn cả trang (Chrome headless không vẽ alert vào ảnh nên ảnh "trước" là trang sau khi bấm OK — không có thông báo nào còn lại). Sau: toast hiện trên modal, không chặn.',
    before: { img: 'truoc-1-b1-loi-trong-modal.png', fact: `Hộp thoại alert() mở: "${truoc.b1.hopThoaiAlert}"; thông báo trong trang: ${truoc.b1.thongBaoTrongTrang.length ? esc(truoc.b1.thongBaoTrongTrang) : 'không có'}` },
    after: { img: 'sau-1-b1-loi-trong-modal.png', fact: `Hộp thoại alert(): ${sau.b1.hopThoaiAlert === null ? 'không có' : sau.b1.hopThoaiAlert}; toast: "${esc(sau.b1.thongBaoTrongTrang[0])}"` }
  },
  {
    title: 'Kế hoạch 44 — Menu admin: chuông + Nhật Ký Hệ Thống + Thông Báo',
    note: 'Trước: chỉ có "Nhật Ký Hoạt Động" (một chi nhánh), không có chuông. Sau: có chuông ở khối Tài khoản, mục Thông Báo và Nhật Ký Hệ Thống.',
    before: { img: 'truoc-2-menu-admin.png', fact: `Mục menu liên quan: ${esc(truoc.menu.links.join(', '))}; chuông: ${truoc.menu.chuong ? 'có' : 'không'}` },
    after: { img: 'sau-2-menu-admin.png', fact: `Mục menu liên quan: ${esc([...new Set(sau.menu.links)].join(', '))}; chuông: ${sau.menu.chuong ? 'có' : 'không'}` }
  },
  {
    title: 'Kế hoạch 44 — Trang /audit',
    note: 'Trước: đường dẫn /audit không tồn tại, app đưa về trang chủ. Sau: trang Nhật Ký Hệ Thống (thẻ 24 giờ, bộ lọc, bảng có IP/thiết bị/kết quả).',
    before: { img: 'truoc-3-trang-audit.png', fact: `Sau khi vào /audit, đường dẫn thật là "${esc(truoc.auditPath)}"` },
    after: { img: 'sau-3-trang-audit.png', fact: `Đường dẫn: "${esc(sau.auditPath)}"` }
  },
  {
    title: 'B2 — Hai thiết bị cùng một tài khoản (thiết bị A sau khi B đăng nhập)',
    note: 'Thiết bị A đăng nhập, thiết bị B (trình duyệt riêng) đăng nhập cùng tài khoản; sau đó access token của A hết hạn nên app phải dùng refresh token của A. Trước: A bị đá ra /login. Sau: A vẫn ở /my-bookings.',
    before: { img: 'truoc-6-b2-thiet-bi-A-sau-khi-B-dang-nhap.png', fact: `Thiết bị A đang ở: "${esc(truoc.b2.thietBiA_sauKhiBDangNhap)}" — còn đăng nhập: ${truoc.b2.thietBiA_conDangNhap ? 'có' : 'KHÔNG'}` },
    after: { img: 'sau-6-b2-thiet-bi-A-sau-khi-B-dang-nhap.png', fact: `Thiết bị A đang ở: "${esc(sau.b2.thietBiA_sauKhiBDangNhap)}" — còn đăng nhập: ${sau.b2.thietBiA_conDangNhap ? 'CÓ' : 'không'}` }
  },
  {
    title: 'B3 — Nhắc lịch: chuông thông báo của khách',
    note: 'Lịch đã xác nhận bắt đầu sau ~60 phút, chạy vòng quét như server làm mỗi 5 phút. Trước: không có chức năng nhắc (không có hàm quét). Sau: thông báo "Sắp tới giờ chơi" nằm trên cùng.',
    before: { img: 'truoc-7-b3-thong-bao-cua-khach.png', fact: `Có hàm quét nhắc lịch: ${truoc.b3.quet.hasReminders ? 'có' : 'không'}; số lịch được nhắc: ${truoc.b3.quet.reminded}` },
    after: { img: 'sau-7-b3-thong-bao-cua-khach.png', fact: `Có hàm quét nhắc lịch: có; số lịch được nhắc: ${sau.b3.quet.reminded}; thông báo trên cùng: "${esc(sau.b3.thongBaoCuaKhach[0].slice(0, 90))}…"` }
  },
  {
    title: 'Kế hoạch 44 — Khách đặt sân, nhân viên có thấy không?',
    note: 'Khách đặt sân qua API, rồi nhân viên chi nhánh 1 mở trang Đặt Sân. Trước: không có chuông. Sau: chuông có chấm đỏ.',
    before: { img: 'truoc-8-nhan-vien-sau-khi-khach-dat-san.png', fact: `Chuông: ${truoc.chuongNhanVien.coChuong ? 'có' : 'không'}; chấm đỏ: ${truoc.chuongNhanVien.chamDo ?? 'không có'}` },
    after: { img: 'sau-8-nhan-vien-sau-khi-khach-dat-san.png', fact: `Chuông: ${sau.chuongNhanVien.coChuong ? 'có' : 'không'}; chấm đỏ: ${sau.chuongNhanVien.chamDo ?? 'không có'} (3 thông báo chưa đọc)` }
  }
];

const card = (label, tone, p) => `
  <figure class="card ${tone}">
    <figcaption><span class="tag">${label}</span>${p.fact}</figcaption>
    <img loading="lazy" src="${b64(p.img)}" alt="${label}: ${p.img}">
  </figure>`;

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trước và Sau</title>
<style>
  :root { --bg:#f8fafc; --fg:#0f172a; --mut:#475569; --card:#fff; --line:#e2e8f0; --bad:#be123c; --ok:#047857; }
  @media (prefers-color-scheme: dark) { :root { --bg:#020617; --fg:#e2e8f0; --mut:#94a3b8; --card:#0f172a; --line:#1e293b; --bad:#fb7185; --ok:#34d399; } }
  body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 system-ui,"Segoe UI",sans-serif; }
  main { max-width:1500px; margin:0 auto; padding:24px 16px 64px; }
  h1 { font-size:26px; margin:0 0 4px } .sub { color:var(--mut); margin:0 0 28px }
  section { margin:0 0 40px } h2 { font-size:19px; margin:0 0 4px } .note { color:var(--mut); margin:0 0 12px; max-width:90ch }
  .row { display:grid; grid-template-columns:1fr 1fr; gap:14px } @media (max-width:900px){ .row{ grid-template-columns:1fr } }
  .card { margin:0; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden }
  .card.before { border-top:4px solid var(--bad) } .card.after { border-top:4px solid var(--ok) }
  figcaption { padding:10px 12px; font-size:13px; color:var(--mut) } .tag { display:inline-block; font-weight:800; margin-right:8px; padding:1px 8px; border-radius:999px; color:#fff }
  .before .tag { background:var(--bad) } .after .tag { background:var(--ok) }
  img { display:block; width:100%; height:auto }
</style></head>
<body><main>
  <h1>Trước và Sau — giai đoạn B và kế hoạch 44</h1>
  <p class="sub">Chụp ngày 18/11/2026 trên Chrome thật. <b>Trước</b> = nhánh <code>backup/main-truoc-giai-doan-a</code>; <b>Sau</b> = nhánh ghép <code>integ/giai-doan-b-tong-hop</code>. Cùng kịch bản <code>chup-truoc-sau.js</code>, cùng DB thử.</p>
  ${pairs.map((p) => `<section><h2>${p.title}</h2><p class="note">${p.note}</p><div class="row">${card('TRƯỚC', 'before', p.before)}${card('SAU', 'after', p.after)}</div></section>`).join('\n')}
</main></body></html>`;

const out = path.join(dir, '..', '54-truoc-sau.html');
fs.writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(1) + ' MB');

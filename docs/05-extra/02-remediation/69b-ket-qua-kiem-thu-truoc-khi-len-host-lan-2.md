# Kiểm thử trước khi lên host — lần 2 (bản backup e38d16d)

Ngày: 2026-11-28 (chạy đêm 27→28/11, giờ Việt Nam).
Bản được kiểm: `backup/main-truoc-giai-doan-a` = **e38d16d**. So với lần 1 (báo cáo 69 (nhánh `test/kiem-thu-truoc-khi-len-host`, commit 8d5fdc3 — chưa merge vào backup), bản 90e382c), bản này có thêm kế hoạch 70 (P1, P2, P3), 71 (E1–E6) và 72 (README).
So với: `main` = 3b136ca (bản Render đang chạy).

## Kết luận

**Lên host được. Không tìm thấy lỗi nào chặn việc deploy.**

- Mọi bộ test đều đạt.
- DB của bản đang chạy nâng cấp lên code mới sạch sẽ.
- 2 lượt quét × 210 trang không có lỗi.
- Các luồng chính (H1–H9) đều đạt, kể cả 6 thay đổi mới của kế hoạch 70–71.

Rủi ro của báo cáo 69 §5.1 (người lạ khoá tài khoản demo 30 phút) **đã hết**: kế hoạch 70 P1 đã sửa, và H8 đo lại đúng như vậy.

## 1. Cách giả lập Render

Docker vẫn không chạy được trên máy này (Windows chưa bật Virtual Machine Platform). Tôi làm như lần 1:

- **Dựng lại image ở dạng thư mục,** theo từng bước của `docker/app.Dockerfile` và `.dockerignore`:
  - backend chỉ cài `npm ci --omit=dev`;
  - frontend build với `VITE_SHOW_DEMO_ACCOUNTS=true`, đặt vào `public/app`;
  - competition-service chỉ cài dependency production;
  - kèm `demo-entrypoint.sh` thật.
- **Chạy `docker/demo-entrypoint.sh` thật,** với biến môi trường như `render.yaml`:
  - `NODE_ENV=production`, `TRUST_PROXY_HOPS=3`, `DEMO_MODE=true`;
  - `COMPETITION_DB_NAME`, `DEMO_ADMIN_PASSWORD` bí mật.
- **Reset ban đêm** chạy đúng các script của `.github/workflows/demo-reset.yml`.

Môi trường tạm: backend :5090, service :5191, DB `bd_full_host` / `comp_full_host`.

## 2. Bộ test (trên e38d16d)

| Bộ | Kết quả |
|---|---|
| Backend `npm test` | 1118 / 1118 |
| Backend `npm run lint` | 0 lỗi |
| `npm run docs:build` (collection ↔ routes) | khớp |
| Tầng bảo mật `npm run test:security` (DB mới migrate + seed `bd_full_host_sec_test`) | 319 / 319 |
| Frontend Vitest | 731 / 731 (59 file) |
| Frontend ESLint | 0 lỗi |
| Frontend `vite build` | thành công |
| competition-service `npm test` | 446 / 447 ở lượt chạy chung, **13 / 13 khi chạy lại riêng file hỏng** (xem dưới) |
| competition-service lint | 0 lỗi |

**Về 1 test service hỏng ở lượt chung** (`liveScoring › bấm 3 game (2–1)`):

- **Bối cảnh.** Lượt đó chạy 36 phút, thay vì vài phút như thường, vì MySQL đang gánh cùng lúc hai lần reset DB demo và tầng bảo mật.
- **Cơ chế hỏng.**
  - Luồng SSE của test dùng token 60 giây.
  - 115 lần bấm điểm trên DB chậm kéo dài quá 60 giây.
  - Service đóng luồng đúng thiết kế khi token hết hạn, nên test chỉ nhận được 56 / 115 sự kiện tỉ số.
- **Chạy lại riêng file:** 13 / 13 đạt.
- **Code service không đổi một dòng nào** kể từ 90e382c, bản đạt 447 / 447 ở lần 1.
- **Ngoài thực tế:** gateway ký token SSE 300 giây và client tự nối lại.

Kết luận: đây là giới hạn thời gian của test khi máy quá tải, không phải lỗi.

## 3. Nâng cấp DB của bản đang chạy (main → e38d16d)

1. Reset `bd_full_host` / `comp_full_host` bằng **code main** (y như DB Render hiện tại sau một đêm reset).
2. Khởi động image e38d16d qua entrypoint thật. Entrypoint tự chạy migration, rồi bật backend và service.

| | Trước (main) | Sau (e38d16d) |
|---|---|---|
| DB chính — migration | 44 | 49 (+5, ~34 s) |
| DB chính — bảng mới | | `user_sessions`, `competition_fee_payments` |
| DB thi đấu — migration | 15 | 16 |
| DB thi đấu — bảng mới | | `registration_holds` |
| Số dòng các bảng có sẵn | | **không đổi bảng nào** |
| Log lỗi khi khởi động | | 0 |

Server lên sau 59 giây. Dịch vụ thi đấu báo `available: true`.

Kế hoạch 70–72 không thêm migration nào, nên đường nâng cấp giống hệt lần 1.

## 4. Quét trang

5 vai trò (khách vãng lai, khách, nhân viên, quản lý, admin) × laptop 1440 và điện thoại 390. Khách được quét cả giao diện tối lẫn sáng. Lần này thêm `/retail?tab=online`.

| Lượt | Số trang | Lỗi JS | 5xx | Trang trắng | Điện thoại cuộn ngang |
|---|---|---|---|---|---|
| Trên DB vừa nâng cấp từ main | 210 | 0 | 0 | 0 | 0 |
| Sau một lần reset ban đêm bằng code mới | 210 | 0 | 0 | 0 | 0 |

Chỉ có một chỗ bị đánh dấu, ở cả hai lượt: nhân viên gõ tay `/competition/reviews` thì nhận 403 kèm thông báo rõ ràng. Đây là đúng thiết kế (chỉ quản lý duyệt) và giống lần 1.

## 5. Các luồng đi thật (2 lần, mỗi lần trên một DB)

| | Luồng | Kết quả |
|---|---|---|
| H1 | `/health`; IP thật của người xem qua 3 proxy (`203.0.113.9`); CSP / X-Frame-Options / nosniff; `/api-docs` 404; dịch vụ thi đấu chạy cùng container | đạt |
| H2 | Khách vãng lai chọn ô ở `/dat-san` → đăng nhập giữa chừng → khôi phục → đặt: POST 201, lịch `pending` | đạt |
| H3 | Nhân viên thấy "đặt sân mới" trong hộp thư → Duyệt: PUT 200, `confirmed` | đạt |
| H4 | Chuông của khách có thông báo "đã được xác nhận" | đạt |
| H5 | DEMO_MODE: đổi mật khẩu khách demo và nhân viên demo → 403 | đạt |
| H6 | Kế hoạch 67: ô chọn tối, tiêu đề hộp sửa nhân viên. Hộp huỷ hoá đơn ở tab Bán lẻ của `/history` phủ từ (0,0), thẻ ở giữa, trọn trong màn hình (laptop + điện thoại; chỉ mở hộp, không bấm xác nhận huỷ) | đạt |
| H7 | Kế hoạch 68 với cấu hình tin 3 proxy: 20 lần sai từ 20 IP → tài khoản thường bị khoá (429), tài khoản khác vẫn 200; token HS512 → 401; JSON hỏng → 400 câu chung | đạt |
| **H8** | **Kế hoạch 70 P1:** 21 lần sai từ 21 IP vào khách demo (bằng SĐT) và nhân viên demo (bằng email) → vẫn 401; đăng nhập đúng ngay sau đó → **200** | đạt |
| **H9-E1** | **Kế hoạch 71 E1:** admin trên điện thoại 390 px thấy ô "Chi nhánh đang xem", đổi sang chi nhánh 2 → trang tải lại, danh sách 200, không cuộn ngang | đạt |
| **H9-E2** | **E2:** khách mới có 3 phiên. Đổi mật khẩu ở `/account` → thẻ "Thiết bị đăng nhập" tự tải lại còn 1 ("Thiết bị này"), vẫn ở `/account`; refresh token của phiên kia → 401 | đạt |
| **H9-E3** | **E3:** khách đặt 2 đơn online tiền mặt → tab "Đơn online" ở `/retail` thấy cả 2. Huỷ đơn 1: nút khoá khi chưa ghi lý do; ghi lý do → 200, DB `cancelled`, lý do nằm trong nhật ký, khách nhận "Cửa hàng đã huỷ đơn hàng". Thu tiền đơn 2 → 201, DB `paid` | đạt |
| **H9-E4** | **E4:** mọi ô nhập ở `/login`, `/forgot-password`, `/reset-password` gắn với một `<label>` | đạt |
| **H9-E6** | **E6:** khung đúng → trống; khung ngược 18:00→17:00 → "không trống" kèm lý do; `24:00`, `25:00`, `abc` → 400; khách POST khung ngược → 400; không có 500 | đạt |

(E5 chỉ là test chạy đúng giờ thật ban đêm. Nó nằm trong 1118 test backend ở trên, và lần này chạy lúc ~2–3 giờ sáng giờ Việt Nam.)

Lần chạy đầu trên DB nâng cấp có 3 mục báo FAIL. Cả 3 đều do kịch bản kiểm thử của tôi, đã sửa kịch bản rồi chạy lại cả bộ:

- đọc sai dạng phản hồi `/public/courts`;
- script nạp sẵn xoá localStorage mỗi lần trang tải lại, trong khi đổi chi nhánh là ghi localStorage rồi reload;
- so giờ bằng `NOW()` (giờ +7 của MySQL) với cột lưu UTC.

Không mục nào là lỗi app.

## 6. Reset ban đêm khi server đang chạy

Chạy lại hai script reset bằng code mới ngay trên server đang phục vụ. Một probe gọi 4 API mỗi 10 giây suốt lúc reset.

- Reset xong: DB chính 649 s, DB thi đấu 333 s. Cả hai chậm hơn bình thường vì máy đang tải nặng.
- Lỗi chỉ có **trong ~3,5 phút** DB chính bị xoá bảng và migrate lại: 28 / 95 lượt probe có 500 ở API cần DB.
  - `/health` luôn 200.
  - `/competition/status` luôn 200.
- Các tác vụ nền 5 phút báo "thiếu bảng" 2 lượt, rồi tự chạy lại bình thường. Không cần khởi động lại server.
- Hiện tượng này giống ghi chú 5.2 của báo cáo 69. Script reset này main cũng dùng y hệt, nên nó không phải điều mới của bản backup.

## 7. Bộ nhớ

Đỉnh: backend 162 MB + service 128 MB ≈ **290 MB**, dưới giới hạn 512 MB của gói Render.

## 8. Ghi chú cho chủ dự án

1. **Rủi ro khoá tài khoản demo (69 §5.1): đã hết** nhờ kế hoạch 70 P1 (H8).
2. **Lúc reset ban đêm** (~3–4 phút): người đang xem demo có thể gặp lỗi. Hiện tượng y như bản đang chạy.
3. **Sau khi deploy:** người đang đăng nhập phải đăng nhập lại một lần (phiên cũ không có `sid`, như 69 §5.3).
4. **Chưa giả lập được:** TLS tới Aiven (`config/dbSsl.js` không đổi so với main), CPU 0,1 nhân, Cloudflare.

## Ảnh

- `69b-anh/dat-san-xong.png` — H2: đặt sân xong.
- `69b-anh/e1-admin-doi-chi-nhanh-dien-thoai.png` — E1: admin đã đổi sang "Chi nhánh Quận 3" trên điện thoại.
- `69b-anh/e2-thiet-bi-sau-doi-mat-khau.png` — E2: sau khi đổi mật khẩu chỉ còn "Thiết bị này".
- `69b-anh/e3-quay-huy-don-online.png` — E3: quầy huỷ đơn #15, còn đơn #16 chờ thu tiền.
- `69b-anh/e3-quay-thu-tien-don-online.png` — E3: sau khi thu tiền.
- `69b-anh/e4-trang-dang-nhap.png` — E4: trang đăng nhập có nhãn.
- `69b-anh/huy-hoa-don-dien-thoai.png` — H6: hộp huỷ hoá đơn trên điện thoại.

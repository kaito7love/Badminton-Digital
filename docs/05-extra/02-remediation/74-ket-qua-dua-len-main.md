# Kết quả kế hoạch 74: đưa backup lên `main` và bản live (P0)

Kế hoạch: [74-ke-hoach-dua-len-main.md](74-ke-hoach-dua-len-main.md). Câu trả lời của bạn ở §8 của kế hoạch.

## Kết luận

**Xong.**
- `main` = `origin/main` = **`fe9761a`**. Đây là commit merge `--no-ff` của backup `b07a422`, nội dung file giống hệt `b07a422`.
- Push lúc 00:06 ngày 30/11/2026 (giờ VN), sau khi bạn nói "Push".
- Bản live chạy `fe9761a` từ 00:08.
- CI 6/6 job xanh.
- Bạn đã tự kiểm phần cần đăng nhập và báo "ổn".

| Bước | Kết quả |
|---|---|
| Giả lập đường quay về (Rollback) | Đạt (§1) |
| Kiểm lần cuối trên tip backup | Đạt (§2) |
| Commit merge vào `main` | `fe9761a`, "Đưa giai đoạn A → kế hoạch 72 lên main (kế hoạch 74, P0)" |
| Push | `3b136ca..fe9761a` |
| CI (run 46287724344) | `backend-test`, `backend-security`, `frontend-build`, `competition-service`, `docker-build`, `e2e`: tất cả `success` |
| Render | `/health` trả `fe9761a` khoảng 2 phút sau push |
| Tôi kiểm bản live, không đăng nhập (§3) | Đạt |
| Bạn kiểm bản live, có đăng nhập (kế hoạch §4.2) | Đạt, theo lời bạn |

## 1. Giả lập đường quay về

**Câu hỏi:** nếu bấm Rollback trên Render, code cũ `3b136ca` có chạy được trên DB đã nâng cấp không?

### Cách làm

Dựng hai bản sao image kiểu thư mục, theo `docker/app.Dockerfile`:
- `3b136ca`: backend và service cài `npm ci --omit=dev`, frontend build với `VITE_SHOW_DEMO_ACCOUNTS=true`.
- `b07a422`: cùng cách.

Chạy với biến môi trường như `render.yaml`: `NODE_ENV=production`, `TRUST_PROXY_HOPS=3`, `DEMO_MODE=true`, có `COMPETITION_DB_NAME`. DB thử là `bd_k74_rb_test` và `bd_k74_rbcomp_test`.

### Các bước và kết quả

| # | Bước | Kết quả |
|---|---|---|
| 1 | Reset hai DB bằng `demo-reset.js` của **code cũ**, cho giống DB Render sau một đêm | DB chính 44 migration / 35 bảng; DB thi đấu 15 / 22 |
| 2 | Nâng cấp bằng code mới (`db:migrate` hai DB) | +5 / +1 migration, thêm `user_sessions`, `competition_fee_payments`, `registration_holds`. **Không bảng có sẵn nào đổi số dòng**, giống báo cáo 69b |
| 3 | Chạy backend mới và đi luồng thật: khách đặt, nhân viên duyệt, mở sân, thêm đồ, thu tiền, quản lý Q3, báo cáo, DEMO_MODE, làm mới token | Đạt hết. DB có dữ liệu "thời code mới": 7 phiên `user_sessions`, 2 thông báo, 2 lịch, 2 hoá đơn |
| 4 | Tắt code mới. Chạy **`docker/demo-entrypoint.sh` thật của code cũ** trên DB đó | Migrate DB chính và DB thi đấu đều báo "No migrations were executed", không lỗi. Các dòng lạ trong `SequelizeMeta` bị bỏ qua. Backend lên, dịch vụ thi đấu cũ lên, `/competition/status` báo `available: true` |
| 5 | Cùng luồng API trên code cũ | Đạt hết |
| 6 | Token do code mới cấp, gửi tới code cũ | Access token vẫn dùng được tới khi hết hạn 15 phút. Refresh token bị 401, nên người dùng phải **đăng nhập lại một lần**, giống chiều đi lên |
| 7 | Bấm tay giao diện cũ, laptop và điện thoại 375 px | Lưới `/dat-san` hiện cả lịch do code mới tạo. Khách thấy 3 lịch và 3 thông báo (2 do code mới tạo). Nhân viên mở sân, đóng sân, thu tiền ra hoá đơn. Mọi request 2xx. Không cuộn ngang |
| 8 | Reset đêm bằng **code cũ** trên DB đã nâng cấp, trong lúc server cũ vẫn chạy | DB về **đúng y** bước 1: 44 / 15 migration, các bảng mới bị xoá, số dòng mọi bảng khớp. Trong lúc reset, dịch vụ thi đấu log "outbox_events doesn't exist" vài giây rồi tự hết. Reset đêm trên Render cũng vậy, không phải mới |
| 9 | Luồng API sau reset | Đạt hết |

**Kết luận:** nút Rollback về `3b136ca` dùng được. Chỉ phải đăng nhập lại một lần, không mất dữ liệu. Đêm đầu tiên sau đó DB tự về đúng schema cũ.

### Trục trặc của môi trường thử (không phải lỗi của code)
- **Git Bash đổi đường dẫn:** `VITE_API_BASE_URL=/api/v1` bị Git Bash đổi thành `C:/Program Files/Git/api/v1`, làm giao diện không gọi được API. Đã build lại mà không đặt biến này (mặc định là `/api/v1`, giống Dockerfile).
- **Thư viện hỏng ở thư mục mượn:** `node_modules` của thư mục giả lập cũ (`h2/main`) bị thiếu file, nên phải cài lại.

## 2. Kiểm lần cuối trên tip backup (`b07a422`, nhánh kế hoạch chỉ thêm tài liệu)

| Bộ | Kết quả |
|---|---|
| Backend `jest` | 1118 / 1118 (76 file) |
| Backend lint | 0 lỗi |
| `docs:build` | 136 operation, khớp 1-1 với 136 route |
| Frontend Vitest | 731 / 731 (59 file) |
| Frontend ESLint | 0 lỗi, 21 cảnh báo (cố ý giữ từ giai đoạn A) |
| `vite build` | Thành công |

Tầng bảo mật, service thi đấu và quét trang không chạy lại: báo cáo 69b đã chạy trên `e38d16d`, và từ đó tới nay không có code đổi.

## 3. Bản live sau deploy, kiểm không đăng nhập

| Kiểm | Kết quả |
|---|---|
| `/health`, `/api/v1/health` | `version: fe9761a` |
| IP trong `/api/v1/health` | Đúng IP công khai của người gọi, nên `TRUST_PROXY_HOPS=3` vẫn đúng |
| Header | CSP, `X-Frame-Options: DENY`, nosniff, HSTS 180 ngày, Referrer-Policy, Permissions-Policy |
| `/api-docs` | 404 |
| `/api/v1/*` không công khai | `Cache-Control: no-store` |
| `/competition/status` | `enabled: true`, `available: true`, `paymentsEnabled: false` |
| `/public/availability/day` | Trả lưới ngày, `lastBookableDate` = hôm nay + 13 |
| `/dat-san` (laptop) | Lưới 4 sân × giờ, sơ đồ mặt bằng, thanh tóm tắt |
| Trang chủ, Đặt sân, Cửa hàng, Thi đấu, Xếp hạng, Đăng nhập (laptop và 375 px) | Không lỗi JS, không cuộn ngang |
| Khối tài khoản demo trên trang đăng nhập | Khớp bảng trong README: 2 quản lý, 3 nhân viên, khách `0903333333`; admin không in mật khẩu |

Tôi **không** gõ mật khẩu vào bản live. Phần có đăng nhập do bạn kiểm.

## 4. Còn lại, ngoài phạm vi P0
- **DB Aiven (kế hoạch 73):** bạn chọn "chưa làm gì". Ngày **21/12/2026** Aiven tắt và xoá MySQL miễn phí. Nếu chưa có hướng xử lý, bản live chết từ ngày đó.
- **P5, khởi động nguội (kế hoạch 73):** chưa chọn.
- **P6, trang portfolio:** giờ có thể đo lại số liệu trên `main` mới.
- **Nhánh merge sau này:** `main` và backup đã cùng nội dung code. Quy tắc "chỉ merge vào backup" của giai đoạn A cần bạn chốt lại.
- **Môi trường thử còn chạy:** :5188 (backend cũ) và :5108 (service cũ), DB `bd_k74_rb_test` / `bd_k74_rbcomp_test`. Tôi để chạy tới khi bạn bảo tắt.

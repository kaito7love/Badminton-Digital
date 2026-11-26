# E2E — 6 luồng chính (Playwright)

Kế hoạch 70, P2. Mỗi luồng chạy ở hai cỡ màn hình: **laptop 1440×900** và **điện thoại 390×844**, trên app giống
bản Render (backend phục vụ luôn bản build frontend, một origin).

| # | File | Luồng |
|---|---|---|
| 1 | `01-dat-san.spec.js` | Khách chưa đăng nhập chọn giờ ở `/dat-san` → đăng nhập giữa chừng → quay lại đúng lựa chọn → đặt → thấy ở `/my-bookings` |
| 2 | `02-mo-san-thanh-toan.spec.js` | Nhân viên mở sân → gọi 2 chai nước → đóng sân, thu tiền mặt → có hoá đơn, phiên có trong Lịch sử |
| 3 | `03-don-online.spec.js` | Khách đặt hàng online (tiền mặt tại quầy) → nhân viên thấy thông báo + đơn đang mở → chốt đơn → hai phía thấy đã thanh toán |
| 4 | `04-bao-cao-doi-chi-nhanh.spec.js` | Admin xem báo cáo, đổi chi nhánh → số liệu theo chi nhánh mới, F5 vẫn nhớ |
| 5 | `05-quan-ly-chi-nhanh.spec.js` | Quản lý chi nhánh Quận 3 chỉ thấy 3 sân của mình; gọi API sang chi nhánh khác → 403/404 |
| 6 | `06-doi-mat-khau.spec.js` | Đăng nhập 2 thiết bị, đổi mật khẩu ở A → B bị đăng xuất, mật khẩu cũ hết dùng được |

Hai chỗ cố ý, ghi rõ trong file test:

- **Luồng 3, bước chốt đơn** đi qua API `POST /sales-orders/:id/checkout`, vì giao diện nhân viên chưa có nút cho việc này.
- **Luồng 4 trên điện thoại** được đánh dấu `test.fail`, vì admin dùng điện thoại chưa có ô đổi chi nhánh (lỗi thật, chưa sửa).

## Chạy trên máy

Cần MySQL, Chrome đã cài sẵn (trên máy dùng `channel: 'chrome'`, không tải trình duyệt), và một DB **mới** đã migrate + seed. Test tạo dữ liệu thật, nên đừng trỏ vào DB đang dùng.

```bash
# 1. DB thử
cd backend
NODE_ENV=test DB_NAME_TEST=bd_e2e_test npx sequelize-cli db:migrate
NODE_ENV=test DB_NAME_TEST=bd_e2e_test npx sequelize-cli db:seed:all

# 2. Build frontend, rồi chạy backend phục vụ luôn bản build (FRONTEND_DIST_DIR phải là đường dẫn tuyệt đối)
npm --prefix ../frontend run build
NODE_ENV=production DB_NAME=bd_e2e_test PORT=5180 TRUST_PROXY_HOPS=1 \
  FRONTEND_DIST_DIR="$(cd ../frontend/dist && pwd)" node src/server.js

# 3. Ở terminal khác
cd e2e && npm ci && npx playwright test          # cả 12 lượt (6 luồng × 2 cỡ màn hình)
npx playwright test --project=dien-thoai          # chỉ điện thoại
npx playwright test 01 --headed                   # xem trình duyệt chạy
```

`TRUST_PROXY_HOPS=1` cho phép mỗi "thiết bị" trong test mang một IP riêng qua `X-Forwarded-For`, nên limiter đăng nhập (10 lần / 15 phút / IP) không chặn bộ test giữa chừng. Đừng dùng cấu hình này cho server có người dùng thật: ở đó số hop phải đúng với số proxy thật (xem `docs/DeploymentGuide.md`).

## Trên CI

Job `e2e` trong `.github/workflows/ci.yml` làm đúng các bước trên với Chromium của Playwright. Job đang ở chế độ **chỉ cảnh báo** (`continue-on-error: true`): job đỏ không làm cả lần chạy CI đỏ. Khi lỗi, report, trace và log server được tải lên thành artifact `e2e-report`.

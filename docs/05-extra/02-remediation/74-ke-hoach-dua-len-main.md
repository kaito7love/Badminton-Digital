# Kế hoạch 74: đưa backup lên `main` và bản live (P0 của kế hoạch 70)

Nhánh `docs/ke-hoach-74-dua-len-main`, cắt từ backup @ `b07a422`.
Trạng thái: **đã duyệt (29/11/2026), xem §8.** Chưa push.

## 1. Hiện trạng (đo ngày 29/11/2026)

| | Commit | Ghi chú |
|---|---|---|
| `main` = `origin/main` = bản live | `3b136ca` (19/10/2026) | Render tự deploy từ `main` (`render.yaml`: `branch: main`). `/health` của bản live trả đúng `3b136ca` |
| `backup/main-truoc-giai-doan-a` | `b07a422` | Đi trước `main` 107 commit, trong đó 35 commit merge. `main` là tổ tiên của backup, nên merge **fast-forward được, không có xung đột** |
| Tag `backup-demo-2026-11-18` | trỏ vào `3b136ca` | Điểm quay về sẵn có, giữ nguyên |

**Những gì sẽ lên live:**
- Giai đoạn A, B, C, D.
- Kế hoạch 44, 46, 55–72.
- 557 file, khoảng 32 000 dòng thêm.

**Đã kiểm trước khi lên host:** [báo cáo 69b](69b-ket-qua-kiem-thu-truoc-khi-len-host-lan-2.md), chạy trên `e38d16d`. Từ `e38d16d` tới tip backup chỉ thêm chính báo cáo đó (8 file tài liệu), nên kết quả vẫn đúng. Kết quả chính:

| Hạng mục | Kết quả |
|---|---|
| Test | Đều đạt: unit 1118, bảo mật 319, Vitest 731, service 447 (1 test hỏng khi máy quá tải, chạy lại riêng thì đạt) |
| Nâng cấp DB của bản live | **Không mất dòng nào**: DB chính +5 migration, DB thi đấu +1 |
| Quét trang | 2 lượt × 210 trang: 0 lỗi |
| Luồng đi thật | H1–H9 đạt |
| Bộ nhớ đỉnh | Khoảng 290 MB / 512 MB |

**Cấu hình:**
- Không có biến môi trường **bắt buộc** mới. VNPay, Sentry, `LOG_LEVEL` đều tuỳ chọn, thiếu thì tự tắt.
- `render.yaml`, `docker/` và `demo-reset.yml` không đổi.
- `ci.yml` có thêm 2 job: tầng bảo mật và E2E. E2E chỉ cảnh báo, đỏ cũng không chặn.

## 2. Phải quyết trước: DB Aiven (kế hoạch 73)

Aiven tắt và xoá MySQL miễn phí ngày **21/12/2026**.
- **Nâng gói (D1):** giữ nguyên kết nối. P0 không phụ thuộc vào việc này, làm trước hay sau đều được.
- **Chuyển sang DB khác (D2):** nên làm D2 xong rồi mới P0, để chỉ deploy và kiểm một lần với cấu hình mới.
- **Không làm gì:** P0 vẫn làm được, nhưng bản live chết từ 21/12 dù code mới hay cũ.

## 3. Các bước

| # | Việc | Ai làm |
|---|---|---|
| 1 | Đóng băng backup: không merge gì thêm cho tới khi P0 xong | — |
| 2 | Kiểm lần cuối trên tip backup: `npm test`, `npm run lint`, `docs:build` (backend); `vitest run`, `lint`, `build` (frontend). Phần nặng (bảo mật, service, quét trang) đã có ở 69b và không có code đổi từ đó | tôi |
| 3 | Đưa vào `main` cục bộ, kiểu fast-forward hoặc commit merge (Q2) | tôi |
| 4 | **Push `origin main`** (Q3). Chọn giờ **xa 03:00 VN** (reset hằng đêm chạy 03:00 và kéo dài 20–30 phút) | bạn hoặc tôi |
| 5 | Theo dõi CI trên GitHub: 6 job. E2E chỉ cảnh báo | tôi đọc kết quả |
| 6 | Render tự build và deploy. Entrypoint tự chạy migration: +5 DB chính, +1 DB thi đấu, khoảng 1 phút. Theo dõi tab Events / Logs trên dashboard Render | bạn (tôi không có quyền vào dashboard) |
| 7 | Kiểm bản live **không cần đăng nhập** (§4.1) | tôi |
| 8 | Kiểm bản live **có đăng nhập** theo danh sách §4.2 | bạn |
| 9 | Báo cáo `74-ket-qua`, cập nhật memory, để P6 (portfolio) đo trên `main` mới | tôi |

**Tác động tới người đang dùng demo:**
- Lúc deploy: một quãng ngắn bản live khởi động lại (gói free).
- Sau deploy: **ai đang đăng nhập phải đăng nhập lại một lần** (phiên cũ không có `sid`, như 69 §5.3).
- Dữ liệu demo giữ nguyên, rồi về trạng thái seed lúc 03:00 như mọi đêm.

## 4. Kiểm sau khi deploy

### 4.1 Tôi kiểm (chỉ đọc, không đăng nhập)
- `/health` trả **đúng mã commit mới**.
- `/api/v1/health` trả IP người gọi đúng, nghĩa là `TRUST_PROXY_HOPS=3` vẫn đúng.
- Header bảo mật (CSP, X-Frame-Options, nosniff). `/api-docs` trả 404.
- `/dat-san` hiện lưới, có sơ đồ mặt bằng. `/thi-dau` có dữ liệu. `/competition/status` báo `available: true`.
- Quét toàn bộ trang công khai ở laptop và điện thoại: 0 lỗi JS, 0 lỗi 5xx, không cuộn ngang.
- Bảng tài khoản demo trong README khớp với khối trên trang đăng nhập của bản live.

Tôi **không gõ mật khẩu** vào bản live công khai, dù là tài khoản demo. Phần cần đăng nhập để bạn làm theo danh sách dưới.

### 4.2 Bạn kiểm (có đăng nhập, khoảng 10 phút)
1. Khách `0903333333`:
   - chọn ô ở `/dat-san` khi chưa đăng nhập → đăng nhập → đặt được;
   - `/account` thấy thẻ "Thiết bị đăng nhập".
2. Nhân viên `employee@badminton.com`:
   - duyệt lịch vừa đặt → khách thấy chuông báo "đã được xác nhận";
   - mở một sân → thêm đồ → đóng sân và thu tiền mặt.
3. Quản lý `manager.q3@badminton.com`: chỉ thấy 3 sân của Quận 3. Báo cáo mở được.
4. Admin trên điện thoại: thấy ô "Chi nhánh đang xem" và đổi chi nhánh được.
5. Đổi mật khẩu khách demo → bị từ chối (DEMO_MODE).

Lỗi nào thì chụp màn hình gửi tôi. Tôi đối chiếu với log Render bạn gửi kèm.

## 5. Nếu hỏng thì quay về
- **Nhanh nhất:** nút **Rollback** trên dashboard Render, về deploy `3b136ca`.
  - DB đã có thêm bảng và cột mới. Code cũ không dùng tới chúng nên vẫn chạy.
  - Rủi ro này chưa được kiểm riêng; nếu bạn muốn, tôi giả lập trước ở bước 2.
- **Sửa nhánh:** commit sửa hoặc `git revert` trên `main` rồi push. **Không force-push** `main`.
- **Dữ liệu:** reset hằng đêm xoá sạch và tạo lại bằng code của `main` lúc đó, nên DB tự về đúng schema của bản đang chạy.

## 6. Ngoài phạm vi
- Không đổi code, cấu hình Render hay secret.
- Không xoá nhánh backup và tag cũ.
- Không deploy trang portfolio (P6 làm sau).
- Sửa `00-tien-do.md` cần bạn cho phép (Q5).

## 7. Câu hỏi chờ bạn quyết
1. **DB Aiven** (kế hoạch 73): đã chọn hướng nào? Nếu là D2 thì hoãn P0 tới khi D2 xong.
2. **Cách đưa vào `main`:**
   - (a) fast-forward: lịch sử thẳng, `main` = `b07a422`;
   - (b) một commit merge "Đưa giai đoạn A → kế hoạch 72 lên main": có dấu mốc rõ trong lịch sử.

   Đề xuất: **(b)**.
3. **Ai push?** Bạn tự push, hay tôi push sau khi bạn trả lời "push" ngay trước bước 4? Và push lúc nào?
4. **Có giả lập trước** đường quay về (code `3b136ca` chạy trên DB đã nâng cấp) không? Thêm khoảng 30 phút. Đề xuất: **có**, vì bản live là thứ người tuyển dụng thấy.
5. Sau P0, có cho cập nhật `00-tien-do.md` (đang dừng ở giai đoạn B) không?

## 8. Câu trả lời của bạn (29/11/2026)

1. **DB Aiven: chưa làm gì.** P0 làm độc lập. Rủi ro vẫn còn: từ 21/12/2026 bản live chết nếu chưa có hướng xử lý (kế hoạch 73).
2. **Commit merge** vào `main`.
3. **Tôi push**, nhưng chỉ khi bạn nói "push".
4. **Giả lập đường quay về trước**: code `3b136ca` chạy trên DB đã nâng cấp.
5. **Cho cập nhật `00-tien-do.md`** sau P0.

Bạn đã bảo bắt đầu: giả lập quay về → kiểm lần cuối → tạo commit merge vào `main` cục bộ, rồi dừng chờ lệnh push.

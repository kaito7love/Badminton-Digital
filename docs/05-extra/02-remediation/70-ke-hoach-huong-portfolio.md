# Kế hoạch 70 — Hướng portfolio xin việc

Nhánh: `docs/ke-hoach-70-huong-portfolio`, cắt từ `backup/main-truoc-giai-doan-a` @ `90e382c`. Chỉ merge vào backup, không đụng `main`, không push.
Trạng thái: **chờ bạn duyệt.** Chưa sửa dòng code nào. (Số 69 đã dùng cho báo cáo kiểm thử trước khi lên host, nhánh `test/kiem-thu-truoc-khi-len-host`.)

Ngày 26/11/2026 bạn đã chọn mục tiêu **portfolio xin việc**, không phải đưa vào quán dùng thật. Vì vậy kế hoạch này không thêm tính năng kinh doanh mới (đặt cọc, lịch cố định, Zalo…). Mọi việc dưới đây nhằm một chuyện: **người tuyển dụng mở link trong 2–5 phút là thấy được chất lượng.**

## 1. Người tuyển dụng thấy gì hôm nay (đo trong repo)

| Chỗ họ nhìn | Hiện trạng | Vấn đề |
|---|---|---|
| Bản demo Render | `render.yaml`: `plan: free`, `branch: main` | Lần mở đầu sau khi nghỉ mất 30–60 giây; `main` vẫn là bản 18/11, **thiếu toàn bộ kế hoạch 44–68** (VNPay, đăng nhập nhiều thiết bị, nhắc lịch, Sentry, backup, trang Cài đặt…) |
| README | 240 dòng, 4 ảnh là badge, 0 ảnh chụp màn hình | Chưa có ảnh/GIF nào cho thấy sản phẩm trông ra sao |
| CI (`ci.yml`) | lint + `npm test` backend, test service có MySQL, Vitest, build, build Docker | **Không chạy `test:security`** (265 test cần DB) và **không có E2E**; không đo coverage |
| Kiểm thử bấm thật | Các đợt 40–69 đều chạy kịch bản Chrome qua CDP | Kịch bản nằm trong scratchpad, **không có trong repo** nên người xem không chạy lại được |
| Tài khoản demo | Báo cáo 69: khoá đăng nhập theo tài khoản (S1, 20 lần sai / 30 phút) | Một người gõ sai 20 lần là tài khoản demo in trên trang đăng nhập bị khoá 30 phút với người xem tiếp theo |

## 2. Việc đề xuất

### P0 — Đưa công việc lên `main` và bản live (quyết định của bạn, không phải code)
Merge `backup/main-truoc-giai-doan-a` vào `main` rồi push để Render tự deploy. Báo cáo 69 đã giả lập đúng cách Render chạy: migrate DB cũ không mất dòng nào, reset đêm chạy được, 2×204 lượt quét trang không có lỗi. Sau khi push, kiểm `/health` ra đúng mã commit và đi lại 8 luồng H1–H8 trên bản live.

### P1 — Tài khoản demo không bị khoá (nhỏ, nên làm trước P0)
Khi `DEMO_MODE=true`, limiter theo tài khoản (S1) bỏ qua các tài khoản demo trong `utils/demoMode.js`. Limiter theo IP vẫn giữ nguyên, nên vẫn chặn được dò mật khẩu hàng loạt. Thêm test cho cả hai chế độ.

### P2 — E2E Playwright trong repo + CI
- Thư mục `e2e/` ở gốc repo, Playwright với Chromium, chạy 2 kích thước màn hình (1440×900 và 390×844).
- 6 luồng chính:
  1. Khách vãng lai chọn giờ ở `/dat-san` → đăng nhập → đặt sân → thấy ở `/my-bookings`
  2. Nhân viên mở sân → thêm phụ kiện → thanh toán tiền mặt → có hoá đơn
  3. Khách mua hàng → đơn tiền mặt → nhân viên xác nhận
  4. Admin xem báo cáo, đổi chi nhánh
  5. branch_manager không vào được trang của chi nhánh khác
  6. Đổi mật khẩu → thiết bị khác bị đăng xuất
- Job CI mới: MySQL service → migrate + seed → build frontend → backend phục vụ bản build (giống Render) → chạy Playwright. Khi lỗi thì lưu trace và ảnh làm artifact.
- Không cần dịch vụ Thi đấu (tính năng tắt khi thiếu `COMPETITION_*`), để job chạy nhanh.

### P3 — CI chạy `test:security` + đo coverage
- Job backend có thêm MySQL service, migrate + seed vào DB tên có chữ `test`, chạy `npm run test:security`.
- Coverage: `jest --coverage` (backend) và `vitest --coverage` (frontend), xuất bản tóm tắt vào trang tóm tắt của job, **không đặt ngưỡng chặn**. Ghi con số thật vào README.

### P4 — README cho người tuyển dụng
- Đầu README: 3–4 ảnh chụp (đặt sân, sơ đồ sân, thu ngân, thi đấu) và 1 GIF ngắn luồng đặt sân, chụp từ dữ liệu demo đã seed và ghi rõ như vậy.
- Mục **"Điểm nhấn kỹ thuật"** gồm 5–6 dòng, mỗi dòng link tới tài liệu chứng minh: bảo mật (32–38, 68), tách microservice (gateway + ES256 + outbox), logic tiền (tính phí giao khoảng, chuyển sân, void), test bám response thật, deploy một container hai tiến trình, vận hành (log, Sentry, backup).
- Bảng tài khoản demo và cảnh báo "lần mở đầu chờ ~1 phút".

### P5 — Giảm thời gian chờ lúc khởi động nguội (cần bạn chọn, xem Q3)
- (a) Workflow GitHub Actions gọi `/health` mỗi 10 phút để Render không ngủ. Một dịch vụ chạy 24/7 tốn khoảng 744 giờ, vẫn nằm trong 750 giờ miễn phí mỗi tháng, nhưng phải kiểm lại điều khoản hiện hành của Render trước khi làm.
- (b) Chỉ báo trước trong README/CV, không làm gì thêm.
- (c) Lên gói trả phí (khoảng 7 USD/tháng).

### P6 — Cập nhật trang portfolio sau P0
Đo lại các con số trên `main` mới (test, số thao tác API, số bảng), chụp lại ảnh, rồi viết lại phần "Chưa làm" vì phần lớn đã xong. Sửa cả `portfolio-site/badminton.html` lẫn Artifact. Bạn tự deploy Vercel như mọi lần.

## 3. Ngoài phạm vi
Không thêm tính năng nghiệp vụ mới, không đổi giao diện người dùng (trừ khi E2E phát hiện lỗi; khi đó tôi báo trước rồi mới sửa), không đổi gói Render nếu bạn không chọn (c).

## 4. Thứ tự và cách kiểm
Mỗi P là một nhánh riêng cắt từ backup, đi theo vòng cũ: kế hoạch → duyệt → làm → kiểm thật → báo cáo → duyệt → merge vào backup.
Thứ tự đề xuất: **P1 → P0 → P3 → P2 → P4 → P5 → P6.**
Tiêu chí xong:
- CI xanh 3 lần liên tiếp với cả job E2E và `test:security`.
- README có ảnh và con số coverage thật.
- Bản live trả đúng commit mới; lần mở đầu thấy trang trong ≤ 5 giây nếu chọn (a).

## 5. Câu hỏi chờ bạn quyết

1. **P0:** Sau P1, đồng ý merge backup vào `main` và push lên Render không? Bạn có muốn tự push không?
2. **P1:** Có miễn khoá theo tài khoản cho tài khoản demo khi `DEMO_MODE=true` không?
3. **P5:** Chọn (a) ping giữ thức, (b) chỉ báo trước, hay (c) trả phí?
4. **P2:** 6 luồng E2E ở mục 2 đã đủ chưa, có cần thêm hay bớt không? E2E có được chặn merge khi đỏ không, hay chỉ cảnh báo lúc đầu?
5. **P4:** README giữ tiếng Việt hay thêm bản tiếng Anh `README.en.md` (nếu bạn nộp cả công ty nước ngoài)?
6. **P6:** Có làm lại trang portfolio ngay sau P0 không?

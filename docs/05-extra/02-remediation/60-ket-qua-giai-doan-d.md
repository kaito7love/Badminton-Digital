# Kết quả giai đoạn D (kế hoạch 59)

Nhánh `feat/giai-doan-d`. Trạng thái: **D1 xong, chờ duyệt**; D2, D3 chưa làm.

## D1 — Service thi đấu: lệ phí + giữ chỗ

### Đã làm (trong `services/competition-service`)
- Migration `20261121100001`: `entry_fee` (INT, mặc định 0) trên `tournaments` và `play_sessions`; bảng `registration_holds`.
- Module mới `hold` (không phụ thuộc module nào; `tournament` và `session` phụ thuộc nó, đã khai ở `check-boundaries`): tạo / xác nhận / nhả / quét hết hạn, resolver theo loại.
- Khách tự đăng ký giải hoặc buổi có phí → **giữ chỗ** (mặc định 15 phút, `HOLD_TTL_MINUTES`), chỗ giữ tính vào sức chứa (`registration.held`, `signup.held`, `spotsLeft` đã trừ), chi tiết công khai có `myHold`.
- API cho app chính, scope `hold:manage`: `GET /v1/holds/{id}`, `POST …/confirm` (idempotent; `confirmed` / `already_confirmed` / `late_confirmed`), `POST …/release`. Quét `hold-expiry` mỗi phút nhả chỗ và đôn người chờ.
- Nhân viên đặt lệ phí khi tạo / sửa giải và buổi qua API (`entryFee`); openapi và `docs/02` đã cập nhật.

### Khác với kế hoạch 59 (nói rõ)
1. **Bảng giữ chỗ riêng**, không thêm trạng thái `pending_payment` vào `tournament_entries` / `session_signups`: nhiều truy vấn lọc `status != 'withdrawn'`, thêm trạng thái sẽ đổi nghĩa chúng.
2. **Giải / buổi có phí hết chỗ → 409 `EVENT_FULL`, không vào hàng chờ** (không ai nên trả tiền để chờ). Hàng chờ cho người miễn phí và nhân viên đăng ký hộ giữ nguyên.
3. Ô nhập "Lệ phí" trên giao diện nhân viên **chưa làm** (để D3); D1 mới có API.

### Kiểm
- Test mới `registrationHolds.test.js` (service thật + MySQL thật): phí 0 không đổi; giải đơn; đôi cặp cố định (2 chỗ, phí ×2, `ALREADY_HELD`); buổi giao lưu; hết chỗ; hết hạn + đôn người chờ; xác nhận lặp; xác nhận trễ còn chỗ / hết chỗ (`HOLD_NO_SEAT`); nhả; khách rút khi đang giữ; quyền (khách, nhân viên, ẩn danh bị 403); tenant khác 404; nhật ký kiểm toán; lệ phí sai → 400.
- Sửa các test cũ khẳng định đúng tập khoá của phản hồi công khai (thêm `entryFee`, `held`).
- Lượt chạy toàn bộ service: 433 đạt, 14 lỗi — tất cả do các test cũ so khớp đúng-từng-khoá hoặc test mới sai kỳ vọng; đã sửa, chạy lại bốn file liên quan: 18 suite / 227 test đạt. `lint` sạch, `check-boundaries` đạt.
- **Chưa chạy lại toàn bộ service một lần nữa sau khi sửa** và chưa chạy `npm test` backend/frontend (D1 không đụng hai nơi đó).

### Chưa kiểm / còn hở
- Nhân viên đăng ký hộ một người đang có giữ chỗ: lúc xác nhận sẽ 409 `ALREADY_REGISTERED` (app chính sẽ coi là cần xử lý tay ở D2); chưa tự nhả giữ chỗ.
- Chưa có app chính gọi (D2) nên luồng tiền chưa chạy từ đầu đến cuối.

## D2 — App chính: bản ghi phí + VNPay (nhánh `feat/giai-doan-d2`)

### Đã làm
- Bảng `competition_fee_payments` (migration `20261121100001`) + model. Trạng thái: `pending → paid → confirmed`; `paid → paid_unconfirmed` (tiền đã nhận nhưng không xác nhận được chỗ); `pending → expired | cancelled`.
- **Nới ràng buộc hoá đơn**: `chk_invoices_one_source` đòi hoá đơn thuộc phiên sân HOẶC đơn bán lẻ; thêm cột `invoices.is_competition_fee` và cho phép hoá đơn lệ phí không thuộc hai loại đó (migration của D2, có `down`). Báo cáo doanh thu hiện chỉ tính theo phiên sân nên hoá đơn lệ phí **chưa vào báo cáo doanh thu** (chưa quyết định có nên vào).
- Cổng `/api/v1/competition/me/tournaments/:id/entries` và `…/sessions/:id/signup`: khi service trả `myHold` của chính khách, cổng lập hoá đơn + giao dịch VNPay + bản ghi phí và thêm `data.payment` (kèm `paymentUrl`, hạn = hạn giữ chỗ). Gọi lại cùng giữ chỗ trả đúng bản ghi cũ. VNPay chưa cấu hình → 400 và **nhả giữ chỗ**. Khách rút (DELETE) → đóng khoản `pending`.
- Đường tiền **dùng lại** `processVnpayIpn` / `processWebhook`: thêm một câu lệnh đánh dấu `paid` cùng giao dịch, rồi sau commit gọi `POST /holds/:id/confirm` của service bằng token scope `hold:manage` (sub `bd:core`). IPN lặp → 02, không gọi xác nhận lần nữa.
- Tác vụ quét 5 phút: đóng khoản quá hạn (+ ân hạn 2 phút cho IPN trễ); thử lại xác nhận cho khoản `paid` mà service chưa nhận (tối đa 12 lần ≈ 1 giờ rồi chuyển đối soát).
- Route mới: khách `GET /competition-fees/:id`, `POST /competition-fees/:id/vnpay-url`; quầy `GET /competition-fees/reconciliation`, `POST /competition-fees/:id/resolve-refunded` (admin / quản lý, theo chi nhánh; chỉ đánh dấu đã hoàn tiền tay — không hoàn qua cổng). Có trong Postman (thư mục 28) và `docs:build` khớp 135 route.

### Kiểm
- Test mới `tests-security/competition-fees.security.test.js` (app thật + MySQL thật + một competition-service GIẢ ghi lại lời gọi/token): 18 test — lập hoá đơn/URL, gọi lại, đồng đội không bị lập phí, buổi giao lưu, VNPay tắt → nhả giữ chỗ, scope `hold:manage`, IPN đủ/lặp/sai tiền/thất bại, trả trong ân hạn, `HOLD_NO_SEAT` và `HOLD_RELEASED` → đối soát (nhật ký + danh sách theo chi nhánh + quyền), service tạm ngưng rồi quét thử lại, hết hạn + IPN muộn bị từ chối, khách rút, quyền xem khoản của mình, trang quay về.
- `npm run test:security` 255/255 (12 suite); `npm test` backend 1049/1049; eslint sạch; `docs:build` khớp.

### Chưa kiểm / còn hở
- **Chưa chạy với competition-service THẬT** và chưa gán scope `hold:manage` ở phía service thật: test dùng service giả nên chưa chứng minh service thật chấp nhận token của app chính (đây là việc đầu tiên của D3 khi đi luồng thật).
- Chưa thử VNPay sandbox thật (như giai đoạn C).
- Nhân viên đăng ký hộ người đang giữ chỗ → xác nhận 409 → vào đối soát (như đã ghi ở D1).
- Hoá đơn lệ phí chưa nằm trong báo cáo doanh thu; chưa có giao diện (D3).

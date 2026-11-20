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

# 55 — Kế hoạch hoàn thiện giai đoạn B (chờ duyệt)

Nhánh: `fix/hoan-thien-giai-doan-b` (từ backup `e98cf97`). Bạn đã chọn cả 4 mục còn dở. Chưa code gì.

## M1. Danh sách thiết bị (B2)
- API (chỉ khách/nhân viên đang đăng nhập, chỉ thấy phiên của chính mình): `GET /auth/sessions` (id, thiết bị rút gọn từ user-agent, IP che bớt, đăng nhập lúc, dùng lần cuối, cờ "thiết bị này"), `DELETE /auth/sessions/:id` (đăng xuất một thiết bị; phiên của người khác → 404), `POST /auth/sessions/revoke-others`.
- Ghi audit `auth.session_revoked`. Thêm 3 route vào Postman trước (`docs:build` bắt buộc khớp).
- Giao diện: mục "Thiết bị đăng nhập" trong trang `/account` (khách) — nút "Đăng xuất" từng thiết bị và "Đăng xuất các thiết bị khác".
- Kiểm thử: unit + `test:security` (IDOR: xoá phiên người khác = 404; token của phiên bị xoá bị 401 ngay) + đi luồng thật trên Chrome với 2 thiết bị.

## M2. Thay confirm()/prompt() (13 chỗ trong 12 file; 2 dòng còn lại trong grep là `liveApi.confirm`, không phải hộp thoại)
- Một hộp thoại dùng chung `ConfirmDialog` + hàm `confirmDialog({ title, message, danger })` trả Promise (cùng kiểu `toast`), có bẫy Tab và trả focus (dùng `components/focusTrap.js`), render qua `Portal`.
- `prompt()` duy nhất (đổi tên khu vực, `CourtLayoutPage`) → hộp thoại có ô nhập.
- Thêm luật ESLint cấm `confirm`/`prompt` như đã làm với `alert` (trang Cài đặt vẫn miễn trừ).
- Kiểm thử: Vitest cho logic hàng đợi/kết quả; Chrome thật: mở từng hộp thoại ở ít nhất 5 trang khác nhau (huỷ lịch khách, xoá sân, xoá khách, huỷ giỏ POS, đổi tên khu vực), cả OK và Huỷ, cả laptop và điện thoại.

## M3. Test thật B1 + B3
- B1: script Chrome đi qua **mọi 14 trang** đã đổi, kích hoạt một lỗi/cảnh báo/thành công mỗi trang, ghi lại toast và xác nhận không có `Page.javascriptDialogOpening`; lưu ảnh + log vào `55-anh/`.
- B3: gửi email nhắc lịch qua SMTP thật. **Cần bạn:** một tài khoản SMTP (Gmail app password hoặc Mailtrap/Ethereal). Tôi ưu tiên Ethereal (hộp thư giả miễn phí, không gửi ra ngoài, không cần mật khẩu của bạn). Nếu không muốn, tôi chỉ chạy bằng Ethereal.
- Ghi rõ trong báo cáo cái gì đã gửi thật, cái gì chưa.

## M4. Đo k6 cho B2
- Chạy `load_test.js` hai lượt trên cùng máy/DB: code backup trước B2 và code sau B2, mỗi bên ≥ 2 lượt (bài học tài liệu 46: không đọc chênh < ~50% giữa hai lượt đơn).
- Báo cáo p95 từng luồng, đặc biệt các luồng có token (`/notifications`, đặt sân). Nếu chậm rõ rệt (> 50% ổn định), đề xuất lưu cache phiên vài giây trước khi sửa — không tự sửa.

## Thứ tự và đầu ra
M1 → M2 → M3 → M4, mỗi mục một commit; cuối cùng báo cáo `56-ket-qua-hoan-thien-giai-doan-b.md` kèm ảnh/log, rồi **chờ bạn duyệt mới merge vào backup** (không đụng `main`, không push).

## Ngoài phạm vi
Trang Cài đặt admin (chưa xong, loại khỏi B), đổi `reminderMinutes` qua UI, tắt nhắc lịch theo từng khách, xoá cột `users.refresh_token` (bạn đã bỏ), giai đoạn C.

## Câu hỏi
1. M3 gửi mail bằng Ethereal (hộp thư thử) là đủ, hay bạn muốn thử SMTP Gmail thật? Mặc định: Ethereal.
2. M1: khách quản lý thiết bị ở `/account` có ổn không? Mặc định: có; nhân viên/admin chưa có giao diện (API dùng chung).

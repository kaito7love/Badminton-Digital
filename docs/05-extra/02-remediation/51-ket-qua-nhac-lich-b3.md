# 51 — Kết quả B3: nhắc lịch trước giờ chơi

> Ngày: 18/11/2026 · Nhánh `feat/nhac-lich-email` (tách từ `backup/main-truoc-giai-doan-a`) · Thuộc [kế hoạch 50](50-ke-hoach-giai-doan-b.md). **Chưa merge, chưa push.**

## Đã làm
- Cột `bookings.reminder_sent_at` (migration `20261118100001`, có `down`).
- `notification_policy.reminderMinutes`: nhắc trước giờ chơi bao nhiêu phút; mặc định **120**, `0` = tắt, hợp lệ 0–1440 (validator `PUT /settings`). Công tắc `email` cũ vẫn điều khiển việc gửi email.
- `NotificationService.sendDueReminders`, chạy trong vòng quét 5 phút của `server.js`: lịch `confirmed` của khách **có tài khoản**, trong cửa sổ `start − N ≤ now < start` theo múi giờ chi nhánh. Tạo thông báo trong app (chuông, loại `booking.reminder`, biểu tượng ⏰) + email sau commit (dùng lại đường gửi của kế hoạch 43: chỉ khi cấu hình SMTP, khách có email, bị nuốt lỗi).
- Chống nhắc đôi: "chiếm" lịch bằng `UPDATE … WHERE reminder_sent_at IS NULL`; đổi sân/ngày/giờ thì đặt lại `null` để nhắc theo giờ mới.
- Không nhắc khi khách vừa đặt ngay trong cửa sổ (khách đang cầm lịch).
- Logic thuần ở `utils/reminderPolicy.js`.

## Bằng chứng
- `npm test` backend **911/911** (62 suite; thêm `reminderPolicy.test.js` 25 case), `npm run lint` backend 0 lỗi, Vitest `components/site` 61/61.
- Chạy trên DB thật: [51-anh/kiem-chung-nhac-lich.txt](51-anh/kiem-chung-nhac-lich.txt) (kịch bản `51-anh/kiem-chung-nhac-lich.js`): lịch trong cửa sổ được nhắc 1 lần; lịch còn xa, lịch vừa đặt, lịch `pending` thì không; quét lần 2 = 0; quét sau 3 giờ thì lịch còn xa được nhắc.

## Chưa làm / chưa kiểm chứng
- **Chưa gửi email thật**: không có SMTP trong môi trường này; phần email dùng lại hàm đã có của kế hoạch 43, chưa chạy lại với B3.
- **Chưa có màn hình sửa `reminderMinutes`** (chỉ qua `PUT /settings`), vì trang Cài đặt admin bị bỏ qua theo yêu cầu.
- **Chưa có công tắc tắt nhắc theo từng khách** (kế hoạch 50 ghi "có thể tắt từng khách"): hiện chỉ tắt toàn hệ thống. Cần thêm cột + màn hình ở `/account` nếu muốn.
- Chưa có test tích hợp tự động cho `sendDueReminders` (cần DB; hiện là kịch bản chạy tay ở trên).

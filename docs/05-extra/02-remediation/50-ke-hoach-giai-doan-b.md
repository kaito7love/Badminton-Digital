# 50 — Kế hoạch giai đoạn B: lõi kinh doanh

> Ngày: 18/11/2026 · Nguồn: [47](47-review-pm-du-an.md) mục R3, I1, N1; bằng chứng trước khi sửa: [49](49-bang-chung-loi-truoc-giai-doan-b.md).
> Trạng thái: **chờ duyệt**. Chưa sửa dòng code nào.
> Quy tắc merge: chỉ vào `backup/main-truoc-giai-doan-a`, **không** vào `main`; không push.

Mục tiêu dự án: portfolio xin việc. Vì vậy ưu tiên các mục **demo được và kể được câu chuyện kỹ thuật**; thứ tự bên dưới theo cách đó.

> **18/11/2026, chủ dự án:** B1 và B2 **để sau**; câu hỏi 1–2 bên dưới cũng để sau. Chưa chọn việc làm tiếp.

## Các mục (mỗi mục một nhánh riêng, tách từ nhánh backup)

| # | Mục | Việc | Bằng chứng "xong" | Ước lượng |
|---|---|---|---|---|
| B1 | **N1 — bỏ `alert()`** | Thay 40 lời gọi ở 14 trang (**bỏ qua `SettingsPage`** — chủ dự án chưa làm trang đó) bằng `InlineNotice` + `utils/serverMessage.js` (đã có mẫu ở `/bookings`, `/my-bookings`). Làm `CartPage`, `OrderDetailPage` (phía khách) trước. Thêm luật ESLint `no-alert` ở mức `error` để không quay lại. | `grep` = 0 dòng; `npm run lint` 0 lỗi; chạy lại `chup-alert.js` → không có sự kiện hộp thoại, ảnh thấy thông báo trong trang; Vitest xanh | 1–2 ngày |
| B2 | **R3 — nhiều thiết bị** | Bảng `user_sessions` (mỗi thiết bị một refresh token + user-agent + lần dùng cuối), giữ xoay vòng và cửa sổ ân hạn 30 s; đổi/đặt lại mật khẩu và đăng xuất-mọi-nơi thu hồi tất cả phiên; migration có `down`. | Lặp 4 bước ở 49 §1: bước 4 trả 200; test Jest cho 2 thiết bị, thu hồi, hết hạn; test bảo mật `npm run test:security` xanh | 3–4 ngày |
| B3 | **I1 — nhắc lịch** | Email nhắc trước giờ chơi (cấu hình trong `notification_policy`), dùng hạ tầng SMTP và `NotificationService` có sẵn; có thể tắt từng khách. Màn hình chính sách đặt sân (đang chỉ sửa được qua `PUT /settings`) làm sau cùng, nếu còn thời gian. | Test đơn vị cho bộ chọn người cần nhắc (múi giờ chi nhánh, không nhắc hai lần); log gửi mail thật qua SMTP thử | 3–4 ngày |

Kế hoạch 44 (thông báo cho nhân viên + nhật ký kiểm toán toàn hệ thống) **không nằm trong B**: nó là kế hoạch cũ chưa duyệt, xem câu hỏi 2.

## Cách làm từng mục

Nhánh → viết bằng chứng "trước" (đã có cho B1, B2) → code → chạy lại cùng lệnh để có "sau" → báo cáo `50-ket-qua-B?-….md` → chờ bạn duyệt → merge vào backup.

## Câu hỏi cần bạn trả lời (chưa trả lời thì không làm phần đó)

1. **Thứ tự**: làm B1 → B2 → B3 như bảng, hay đổi?
2. **Kế hoạch 44** (thông báo nhân viên + audit hệ thống, nằm ở nhánh `feat/thong-bao-nhan-vien-va-audit`, commit `7a36f93`, trạng thái "chờ duyệt" từ 16/10): bỏ, giữ để sau, hay đưa vào B? Nó khá nặng và hợp với câu chuyện portfolio (audit/IP/thiết bị), nhưng không thuộc review 47.
3. **B3**: có muốn làm màn hình chính sách đặt sân luôn, hay chỉ email nhắc?

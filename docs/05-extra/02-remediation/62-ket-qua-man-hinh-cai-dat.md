# Kết quả kế hoạch 62 — Màn hình Cài đặt chính sách

Nhánh `feat/ke-hoach-62-man-hinh-chinh-sach`. Đã làm đúng phạm vi kế hoạch 62 (bạn duyệt: bỏ giá giả, giờ dùng chung cả chuỗi, không dựng `store_info`).

## Đã làm
- **Giao diện** `pages/Settings/SettingsPage.jsx` viết lại: 4 thẻ (giờ mở cửa & cao điểm · chính sách đặt sân · thông báo · giảm giá nhân viên), mỗi thẻ lưu riêng một khoá qua `PUT /settings`, nút Lưu chỉ bật khi có thay đổi, có "Hoàn tác". Đã bỏ hai thẻ giá giả và việc ghi đè lại `pricing`/`branding`; bỏ `alert()` (dùng toast + `InlineNotice` + `confirmDialog`); gỡ miễn trừ ESLint của trang này.
- **Logic thuần** `settingsForm.js` + 17 test Vitest (đọc setting → ô nhập, kiểm lỗi cùng nghĩa với backend, body gửi lên giữ khoá lạ của `operating_hours`, cảnh báo khi chính sách tự huỷ chặt hơn, cảnh báo `pricing` kiểu cũ đè giờ cao điểm).
- **Backend**: `operatingHoursViolation` kiểm chéo trường (đóng sau mở; cao điểm bắt đầu < kết thúc; cao điểm nằm trong giờ mở cửa) ở cả `PUT /settings` và `PUT /settings/operating-hours`. Trước đây khung vô nghĩa vẫn lưu "thành công" rồi hệ thống lặng lẽ rơi về 05:00–23:00. Không thêm route (docs:build vẫn 136 route).
- CLAUDE.md đã sửa câu "no Settings UI yet".

## Kiểm
| Bộ | Kết quả |
|---|---|
| Frontend Vitest | 649 pass (52 file) |
| Backend Jest | 1059 pass (72 suite), thêm `settingsOperatingHours.test.js` |
| Security (DB `bd_b2_test`) | 261 pass (13 suite), thêm `settings.security.test.js`: nhân viên / quản lý chi nhánh ghi cài đặt → 403; khung sai → 400 ở cả hai đường và setting không đổi; lưu hợp lệ có dòng nhật ký `setting.updated` |
| ESLint | 0 lỗi (21 cảnh báo cũ, không có ở trang Cài đặt) |
| `docs:build` | khớp 136 route |

## Đi thật trên Chrome (backend bản mới :5001 trên `bd_b2_test`, Vite :5181)
- Trang thật hiện đúng giờ đang lưu; gõ giờ đóng 04:00 → báo "Giờ đóng cửa phải sau giờ mở cửa" ngay trên thẻ, không gửi lên.
- Gọi thẳng API với khung sai (đóng 05:00 < mở 23:00; cao điểm kết thúc 23:00 > đóng 22:00) → **400**, setting không đổi.
- Giờ đóng 22:00 + cao điểm từ 18:00 bằng giao diện → toast "Đã lưu cài đặt"; lưới `/public/availability/day` còn 17 ô 05:00–22:00, ô cao điểm là 18:00–20:00; đặt sân 22:00–23:00 bị từ chối "Quán chỉ nhận đặt sân trong khung 05:00–22:00".
- Trần 1 lịch + tự huỷ 2 giờ: bấm Lưu → hộp "Chính sách mới chặt hơn" nêu rõ lịch đang chờ duyệt cũng bị áp; bấm Huỷ → không lưu; "Vẫn lưu" → lưu. Khách đặt lịch thứ nhất 201, lịch thứ hai **400 `BOOKING_LIMIT`** ("Bạn đang giữ 1 lịch chưa chơi (tối đa 1)").
- Thẻ thông báo + giảm giá (tắt email, nhắc 0, giảm 15%) lưu đúng ở khung 375 px; không tràn ngang (scrollWidth = 375).
- Phát hiện khi đi thật: ô giờ bị cắt chữ AM/PM ở 375 px → đã thu padding/cỡ chữ ô giờ (sửa trước khi chạy bộ test).
- Mọi giá trị đã khôi phục về mặc định trên DB thử; lịch thử đã huỷ.

## Chưa kiểm / còn mở
- Hiệu lực của "tự huỷ lịch chưa duyệt" và "nhắc lịch = 0" **không đi tay** trên Chrome (cần chờ tác vụ quét 5 phút / thời gian thật); hai chính sách này đã có test tích hợp từ kế hoạch 42–43 và giao diện chỉ ghi đúng số vào cùng khoá.
- Ô giờ ở 375 px với giờ 2 chữ số buổi chiều ("11:00 PM") có thể vẫn hơi sát mép tuỳ trình duyệt; đã đo `scrollWidth == clientWidth` nhưng chưa chụp lại sau chỉnh cuối.
- Cài đặt vẫn dùng chung cả chuỗi; giờ mở cửa theo chi nhánh để kế hoạch sau.
- Backend :5000 của bạn vẫn chạy code cũ (khung sai vẫn lưu được) cho tới khi khởi động lại bằng nhánh này.

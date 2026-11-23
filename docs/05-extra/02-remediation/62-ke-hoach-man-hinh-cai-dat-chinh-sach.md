# Kế hoạch 62 — Màn hình Cài đặt chính sách (còn thiếu của giai đoạn B)

Nhánh: `feat/ke-hoach-62-man-hinh-chinh-sach` (cắt từ `backup/main-truoc-giai-doan-a` @ `0bfc054`). Chỉ merge vào backup, không đụng `main`.
Trạng thái: **chờ duyệt** — chưa viết dòng code nào.

Nguồn: báo cáo review PM 47, mục I1 ("màn hình `booking_policy` / `notification_policy`"); CLAUDE.md ghi "no Settings UI yet — `PUT /settings`".

## Hiện trạng (đã đọc code + DB thử)

Backend đã đủ: `PUT /settings` (chỉ `admin`) nhận 7 khoá đã biết, có validator từng trường, mỗi lần lưu đều ghi nhật ký kiểm toán, `SettingService` đọc DB mỗi lần gọi (không cache → có hiệu lực ngay). Cái thiếu là **giao diện**, và trang `/settings` hiện có còn **gây hiểu lầm**:

| Vấn đề của trang hiện tại | Chi tiết |
|---|---|
| Giờ mở cửa không hiện đúng | Trang chờ dạng mảng `[{day, open, close}]` nhưng DB lưu `{open, close, peak_start, peak_end}` → vòng lặp không vẽ gì, không sửa được |
| Hai thẻ "Giá khung giờ" là **giá giả** | Hiện 180.000 / 120.000đ do hằng số trong trang; giá thật nằm ở từng sân (`courts.peak_price_per_hour`), setting `pricing` không được đọc để tính tiền |
| "Lưu" ghi đè lại `pricing`/`operating_hours`/`branding` nguyên xi | Gửi lại đúng giá trị đã tải — vô ích và nguy hiểm khi hai admin cùng mở |
| Chưa có chỗ sửa | `booking_policy` (3 số), `notification_policy` (công tắc email, phút nhắc) |
| Dùng `alert()` | Trang này đang được ESLint miễn trừ từ giai đoạn B |
| Giờ cao điểm không sửa được | Chỉ `getPeakHours` đọc `operating_hours.peak_start/peak_end` (hoặc `pricing.peakStartHour`/`Time` nếu có — các biến thể cũ) |

## Phạm vi đề xuất

Một trang **Cài đặt** (admin) chia thẻ, mỗi thẻ có nút Lưu riêng, chỉ bật khi có thay đổi:

1. **Giờ mở cửa & giờ cao điểm** (`operating_hours`): giờ mở, giờ đóng, bắt đầu/kết thúc cao điểm. Ghi đè đúng các khoá này, **giữ nguyên khoá lạ** khác trong cùng setting. Cảnh báo nếu setting `pricing` còn mang `peakStartHour`/`peakStartTime` (biến thể cũ đè lên giờ cao điểm).
2. **Chính sách đặt sân** (`booking_policy`): tối đa lịch đang giữ/khách (0 = không giới hạn), số giờ tự huỷ lịch chưa duyệt (0 = tắt), số phút trước giờ chơi. Hiện kèm giá trị mặc định và giải thích công thức hết hạn bằng một câu ví dụ.
3. **Thông báo** (`notification_policy`): công tắc email, số phút nhắc trước giờ chơi (0 = tắt nhắc).
4. **Giảm giá của nhân viên** (`discount_policy`): giữ nguyên, chuyển vào thẻ riêng.
5. **Bỏ** hai thẻ giá giả, thay bằng một dòng "Giá sân đặt riêng cho từng sân" kèm liên kết sang trang Sân; bỏ việc ghi đè lại `pricing`/`branding`.
6. Bỏ `alert()` (dùng `utils/toast` + `InlineNotice`) và **gỡ miễn trừ ESLint** cho trang này.

Logic thuần (đọc setting → giá trị ô nhập, ô nhập → body, kiểm tra trùng luật backend, phát hiện thay đổi) tách ra `pages/Settings/settingsForm.js` + Vitest, cùng khuôn `lib/` của các trang khác.

### Backend (nhỏ)
- Thêm kiểm tra **chéo trường** cho `operating_hours` ở cả `PUT /settings` và `PUT /settings/operating-hours`: `close > open`, `peak_start < peak_end`, cao điểm nằm trong giờ mở cửa → 400 có thông báo tiếng Việt. Hiện backend chỉ kiểm từng giờ, còn khung vô nghĩa thì **lặng lẽ rơi về 05:00–23:00** nên admin lưu "thành công" mà không có hiệu lực.
- Không thêm route mới → Postman / `docs:build` giữ 136 route (cập nhật mô tả schema nếu cần).

## Điều phải cảnh báo trên giao diện (hành vi thật, đã đọc code)
- Giảm "số giờ tự huỷ" hoặc đổi số phút trước giờ chơi **áp cho cả lịch `pending` đã có**: tác vụ quét 5 phút kế tiếp có thể huỷ hàng loạt lịch của khách. Hộp xác nhận nói rõ khi giá trị mới chặt hơn.
- Trần lịch/khách chỉ chặn lần đặt **mới**, không huỷ lịch đã có.
- Cài đặt **dùng chung cả chuỗi** (bảng `settings` một dòng mỗi khoá) — giờ mở cửa khác nhau theo chi nhánh **ngoài phạm vi**; giao diện ghi rõ "áp dụng cho mọi chi nhánh".

## Ngoài phạm vi
`store_info` và `branding` (không có chỗ nào đọc — để nguyên, không dựng giao diện cho dữ liệu chết); giờ mở cửa/giá theo chi nhánh; sửa giá từng sân (đã có ở trang Sân); lịch sử thay đổi trên trang (đã có `/audit` cho admin).

## Kiểm và báo cáo
1. Jest cho kiểm tra chéo trường; test bảo mật DB: chỉ `admin` ghi được (nhân viên / quản lý chi nhánh 403), khung sai → 400 và setting **không đổi**, mỗi lần lưu có dòng kiểm toán.
2. Vitest cho `settingsForm.js` + render tĩnh các thẻ.
3. **Đi thật trên Chrome (laptop + điện thoại 375 px), mỗi chính sách phải thấy hiệu lực thật:** đặt trần 1 → khách đặt lịch thứ hai bị chặn `BOOKING_LIMIT`; đổi giờ đóng → lưới `/dat-san` đổi theo; đổi giờ cao điểm → giá báo đổi; tắt tự huỷ → lịch chờ không bị quét; nhắc lịch 0 → không có thông báo nhắc.
4. Chạy lại toàn bộ bộ test (backend, security, frontend, eslint, `docs:build`); viết `62-ket-qua-man-hinh-cai-dat.md`; trình bạn duyệt rồi mới merge vào backup.

## Cần bạn quyết
- Đồng ý **bỏ hai thẻ giá giả** và việc ghi đè lại `pricing`/`branding` không?
- Giờ mở cửa **dùng chung cả chuỗi** (không theo chi nhánh) — chấp nhận ở bản này?
- Có muốn thêm `store_info` (tên, điện thoại, địa chỉ quán) không? Đề xuất **không**, vì chưa có nơi nào hiển thị nó.

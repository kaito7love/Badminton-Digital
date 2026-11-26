# Kết quả 71 · E6: hỏi lịch trống bằng khung ngược / qua nửa đêm

Nhánh: `fix/e6-hoi-lich-trong-khung-nguoc`, cắt từ nhánh E5 (`fix/e5-test-dat-san-gio-khuya`), vì các test của E6 nằm trong file test mà E5 thêm vào. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Vấn đề (tìm ra khi dò ca nửa đêm cho E5)
`BookingService.checkAvailability` là nơi duy nhất trả lời câu hỏi "khung này đặt được không". Nó kiểm trạng thái sân, giờ đã qua, giờ mở cửa và trùng lịch, nhưng **không kiểm giờ kết thúc có sau giờ bắt đầu không**. Hệ quả:

| API | Trước khi sửa |
|---|---|
| `GET /public/availability` (không cần đăng nhập) | 23:00→01:00 và 22:00→21:00 → **`available: true`** |
| `GET /bookings/availability` (nhân viên) | Như trên. Route còn không kiểm dạng giờ: "25:00" → **còn trống**, "abc" → **500** |

Không đặt lịch sai được, vì `POST`/`PUT /bookings` có kiểm riêng. Nhưng API nói "còn trống" rồi lúc đặt lại bị từ chối, và có một đường trả 500. Hiện giao diện chưa gọi hai API này (trang `/dat-san` dùng lưới ngày), nên chưa ai gặp phải trên màn hình.

## 2. Đã sửa
| File | Thay đổi |
|---|---|
| `services/BookingService.js` | Thêm hàm thuần `isValidTimeRange`: giờ phải đúng dạng `HH:mm`/`HH:mm:ss` trong khoảng 00:00–23:59 (không có 24:00), và giờ kết thúc phải sau giờ bắt đầu, tính theo phút như `createBooking`. `checkAvailability` gọi hàm này **trước tiên, không đụng DB**; sai thì trả lý do mới `INVALID_TIME_RANGE` kèm câu "Giờ kết thúc phải sau giờ bắt đầu, trong cùng một ngày (HH:mm, 00:00–23:59)" |
| `validations/bookingValidation.js` | `checkAvailabilityRules` kiểm dạng giờ bằng cùng regex với `createBookingRules` (trước đây chỉ có `notEmpty`). "25:00", "24:00", "abc" → 400 |

Vì `POST`/`PUT /bookings` cũng đi qua `checkAvailability`, giờ chúng có thêm một lớp kiểm thứ hai. Thông báo lỗi khi đặt hay sửa lịch không đổi, vì các kiểm sẵn có vẫn chạy trước.

**Thứ tự kiểm trong CLAUDE.md** (đoạn "Booking rules and the day grid") hiện ghi là "court status → window ended → operating hours → overlap". Giờ có thêm một bước "khung giờ hợp lệ" đứng đầu. **Tôi chưa sửa CLAUDE.md** vì việc đó cần bạn đồng ý.

## 3. Kiểm
- **Unit:** file mới `tests/bookingTimeRange.test.js` có 23 test:
  - khung thường, kể cả sát giờ mở/đóng cửa và dạng `HH:mm:ss`;
  - 6 khung qua đêm hoặc ngược;
  - 12 dạng giờ sai;
  - `checkAvailability` trả lời mà **không đụng DB** (dùng sân không tồn tại, không có DB).

  `bookingPastSlot.test.js` có test khoá danh sách lý do từ chối; test này đỏ đúng như thiết kế khi thêm lý do mới, và tôi đã bổ sung `INVALID_TIME_RANGE` vào. Cả bộ: **1118/1118**. Lint sạch.
- **Test bảo mật** `overnight.security.test.js`: 6 `test.failing` của E6 nay là `test` thường và kiểm chặt hơn:
  - lý do và câu tiếng Việt;
  - người lạ hỏi 4 khung sai → 200 kèm "không đặt được";
  - giờ sai dạng → 400;
  - nhân viên hỏi khung ngược → `INVALID_TIME_RANGE`; "abc", "25:00", "24:00", rỗng → 400;
  - đối chứng: khung hợp lệ vẫn báo "còn trống".
- **Đỏ trước khi sửa:** tạm gỡ bản sửa trong `src` thì 23/23 unit test mới và 10 test API mới đều đỏ. Có bản sửa thì tất cả xanh.
- **Cả bộ test bảo mật:** 319/319 ở giờ thật, và 319/319 khi chạy như thể lúc 23:20.
- `docs:build`: 136/136 route khớp. Không thêm route.
- **Bấm tay**, server `NODE_ENV=production` ở :5185 (DB mới `bd_e6_test`, worktree `e6-wt`):
  - Điện thoại 375 px, tài khoản khách: `/dat-san` → chọn khung cuối ngày **22:00–23:00** → xác nhận → `/my-bookings` hiện "Chờ xác nhận". Ảnh `71-anh/e6-dat-khung-cuoi-ngay-dien-thoai.jpg`.
  - Desktop, tài khoản nhân viên: `/bookings` → Đổi lịch → giờ kết thúc **01:00** → form báo "Giờ kết thúc phải sau giờ bắt đầu", lịch không đổi. Ảnh `71-anh/e6-doi-lich-qua-dem.jpg`. Đổi sang 21:00–22:00 → lưu được.
  - `curl` tới `/public/availability`: 23:00→01:00 và 22:00→21:00 → `available: false` kèm câu mới; 20:00→21:00 → `true`; 24:00 → 400.
  - Log server **0 dòng lỗi**, chỉ có các cảnh báo 400 do tôi cố tình gửi giờ sai.

## 4. Ảnh hưởng
- API: `GET /bookings/availability` trả 400 cho giờ sai dạng (trước là 200 hoặc 500). Hai API availability trả `available: false` kèm `reason: INVALID_TIME_RANGE` cho khung ngược hoặc qua đêm.
- Không có migration, không có route mới. Không đụng giao diện.

## 5. Còn chờ bạn
- Duyệt rồi merge vào backup (sau E5).
- Có cập nhật thứ tự kiểm của `checkAvailability` trong CLAUDE.md không.
- Server :5185 (`bd_e6_test`, `e6-wt`) vẫn đang chạy.

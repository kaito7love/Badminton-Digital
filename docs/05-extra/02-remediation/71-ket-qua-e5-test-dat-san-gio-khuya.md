# Kết quả 71 · E5: test bảo mật `booking-flow` đỏ lúc khuya

Nhánh: `fix/e5-test-dat-san-gio-khuya`, cắt từ backup @ `1c923fc`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.** Chỉ sửa test, không đụng mã chạy thật.

## 1. Vấn đề
Phát hiện khi làm E3 (`71-ket-qua-e3-chot-don-online.md` §4). Hai test trong `backend/tests-security/booking-flow.security.test.js` cần một khung giờ **hôm nay** chưa kết thúc, vì mở sân từ lịch chỉ nhận lịch của hôm nay (`BOOKING_WRONG_DAY`). Chi nhánh đóng cửa lúc 23:00, nên:

| Test | Khi chạy từ ~21:00 giờ VN |
|---|---|
| "Vòng đời: đặt → xác nhận → mở sân → checkout" | Từ 23:00 tới 24:00 không còn khung nào để đặt → **đỏ** (`expect(booking).toBeTruthy()`) |
| "…lịch hôm nay lệch giờ → 409 rồi 201 khi có cờ" | Từ khoảng 21:00 không còn khung "chưa qua mà lệch giờ" → phần 409/201 **tự bỏ qua** (`return`), test vẫn xanh mà không kiểm gì |

Job CI `backend-security` chạy vào 16:00–17:00 UTC sẽ đỏ dù code không có lỗi.

## 2. Đã sửa
Chỉ một file test:
- Thêm `useDaytimeClockIfLate()`. Nếu giờ VN ≥ 21:00, test **dời riêng `Date` lên 15 giờ** (21:00–23:59 thành 12:00–14:59 hôm sau) bằng `jest.useFakeTimers({ now, advanceTimers: true, doNotFake: [mọi timer] })`.
  - `setTimeout`, `setInterval`, `nextTick`… vẫn là thật, vì driver MySQL và supertest cần chúng.
  - Đồng hồ vẫn chạy tiếp. Dời một khoảng chứ không đặt một mốc cố định, vì `unique()` sinh SĐT từ `Date.now()`. Đặt mốc cố định (bản thử đầu tiên của tôi) làm SĐT bị trùng giữa các test và giữa các lần chạy.
  - `afterEach(() => jest.useRealTimers())` trả lại đồng hồ thật cho các test sau.
- Hai test trên gọi helper này ở dòng đầu.
- Test lệch giờ: thay `if (hour === null) return;` bằng `expect(hour).not.toBeNull()`, để phần 409/201 không còn tự bỏ qua.

## 3. Kiểm
DB thử `bd_e71d_sec_test`. Không thể chờ tới 23h, nên tôi giả lập giờ bằng một file setup tạm (chỉ nằm trong scratchpad, không commit). File này cho cả file test chạy từ một mốc giờ chọn trước và đồng hồ vẫn trôi theo giờ thật.

| Bản | Giờ chạy | `booking-flow` (57 test) |
|---|---|---|
| Cũ | 23:20 giả lập | **56/57**: đỏ đúng test "Vòng đời" |
| Cũ | 21:10 giả lập | 57/57, nhưng phần 409/201 bị bỏ qua |
| Mới | giờ thật (~01:00) | 57/57 |
| Mới | 04:30 · 20:40 · 21:05 · 23:00 · 23:45 giả lập | 57/57 ở cả năm mốc |

Cả bộ test bảo mật với bản mới:
- Giờ thật: **275/275**.
- 23:20 giả lập: **275/275**.

Không còn test nào khác bị đỏ vì giờ khuya. Trước khi sửa, lúc chạy thật sau 23:00 cả bộ chỉ đạt 274/275. ESLint sạch.

## 4. Ảnh hưởng
Không đụng `src/`, migration, API hay giao diện. Test unit (`npm test`) không bị ảnh hưởng, vì file này chỉ chạy trong `npm run test:security`.

## 5. Còn chờ bạn
- Duyệt rồi merge vào backup.

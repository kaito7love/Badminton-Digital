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

## 4. Bổ sung: dò mọi tình huống quanh nửa đêm (theo yêu cầu "test all case để tìm lỗi")
File mới `backend/tests-security/overnight.security.test.js`, 35 test trên MySQL thật. Mỗi test tự đặt đồng hồ (`setVenueClock(ngày, giờ)`, chỉ dời `Date`). Ngày thử D được chọn ngẫu nhiên 40–400 ngày tới để các lần chạy không đè nhau. Lịch tạo ra được huỷ ở cuối. Tiền sân kỳ vọng được **tính tay** trong test, không gọi lại `priceCalculator`, để không có chuyện code tự kiểm chính nó.

| Nhóm | Ca thử | Kết quả |
|---|---|---|
| Đặt lịch qua đêm (nhân viên và khách, 9 × 2 ca) | 23:00→01:00, 22:00→00:00, 22:00→**24:00**, 23:59→00:59, 22:30→23:30 (quá giờ đóng), 23:00→23:59, 00:00→01:00 (trước giờ mở), 22:00:00→22:00:30 (0 phút), 22:00→22:00 | ✅ Tất cả 400, không tạo lịch nào. Đối chứng: 22–23 ngày D và 05–06 ngày D+1 cùng sân đều đặt được, không bị coi là trùng |
| Sửa lịch thành qua đêm | endTime 01:00 · startTime 22:30 > endTime · 23:00→01:00 · 24:00 · 22:00→23:30 | ✅ Tất cả 400, lịch giữ nguyên giờ. Dời sang ngày sau, giữ giờ → 200 |
| Cài giờ mở cửa qua đêm | 22:00→02:00 · close 24:00 · cao điểm 22:00→02:00 | ✅ 400, setting không đổi |
| "Hôm nay" quanh nửa đêm | 23:30 ngày D · **00:30 ngày D+1, lúc UTC vẫn là ngày D** | ✅ Khung 22–23 của D bị coi là đã qua, D+1 đặt được. Lưới ngày dùng ngày theo giờ VN (D+1 chưa có ô "đã qua"; D trả 400 "ngày đã qua") |
| Cửa sổ đặt trước 14 ngày của khách | 23:59 ngày D · 00:01 ngày D+1 | ✅ 23:59: D+13 được, D+14 bị chặn. 00:01: D+14 được |
| Chơi quá nửa đêm | Mở 22:30 ngày D, thu tiền 00:30 ngày D+1 | ✅ Tính đủ 2 giờ. **Doanh thu vào ngày D+1**, ngày D không đổi |
| Chuyển sân qua đêm | Mở 21:30 (còn 30 phút cao điểm), chuyển sân 23:30, thu 00:30 | ✅ Tiền = đoạn sân cũ (có cao điểm) + đoạn sân mới, làm tròn một lần |
| Mở sân sau giờ đóng cửa | Quầy mở sân cho khách vãng lai lúc 23:30, thu tiền 00:15 | ℹ️ **Được phép**: giờ mở cửa chỉ áp cho việc đặt lịch. Test ghi lại hành vi này; nếu sau này bạn muốn chặn thì test sẽ đỏ |
| **Hỏi lịch trống** bằng khung ngược hoặc qua đêm | `/public/availability` và `/bookings/availability`: 23:00→01:00, 22:00→21:00, 25:00→26:00, abc→xyz | 🐞 **Lỗi E6**, xem dưới |

### 🐞 E6 (mới, chưa sửa, chờ bạn duyệt)
`BookingService.checkAvailability` không kiểm giờ kết thúc có sau giờ bắt đầu không, nên:
- `GET /public/availability` (khách, không cần đăng nhập) với 23:00→01:00 hoặc 22:00→21:00 trả **`available: true`**.
- `GET /bookings/availability` (nhân viên) cũng vậy. Route này còn **không kiểm định dạng giờ**: "25:00" → "còn trống", "abc" → **500**.

Mức 🟡: **không đặt lịch sai được**, vì `POST`/`PUT /bookings` có kiểm riêng (cả 18 + 5 ca ở trên đều bị chặn). Nhưng API trả lời sai: ai dựa vào nó (giao diện hoặc tích hợp sau này) sẽ báo "còn trống" rồi lúc đặt lại bị từ chối. Ngoài ra còn có một đường trả 500.

Hướng sửa (chưa làm):
1. Đưa kiểm "giờ kết thúc > giờ bắt đầu" vào `checkAvailability`, nơi duy nhất trả lời "đặt được không" theo CLAUDE.md.
2. Cho `checkAvailabilityRules` dùng cùng regex giờ như route public.

Sáu test ghi lỗi này dùng `test.failing` theo quy ước sẵn có của tầng test bảo mật: đang PASS vì lỗi còn đó. Tôi đã thử vá tạm (không commit) thì **đúng 6 test này** lật đỏ, 29 test còn lại vẫn xanh. Sửa xong thì đổi chúng thành `test` thường.

### Kết quả chạy
- `overnight` chạy 3 lần (mỗi lần một ngày D khác): 35/35 cả 3 lần.
- Cả bộ test bảo mật: **310/310** ở giờ thật, **310/310** ở 23:20 giả lập.
- Unit: 1095/1095.

## 5. Ảnh hưởng
Không đụng `src/`, migration, API hay giao diện; chỉ thêm và sửa test. Test unit (`npm test`) không bị ảnh hưởng, vì các file này chỉ chạy trong `npm run test:security`.

## 6. Còn chờ bạn
- Duyệt rồi merge vào backup.
- Có sửa E6 không: theo hướng ở §4, trên nhánh riêng.
- Mở sân sau giờ đóng cửa: giữ như hiện tại (quầy tự quyết) hay chặn.

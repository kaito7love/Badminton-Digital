# Kết quả 71 · E5: test bảo mật `booking-flow` đỏ lúc khuya

Nhánh: `fix/e5-test-dat-san-gio-khuya`, cắt từ backup @ `1c923fc`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.** Chỉ sửa và thêm test, không đụng `src/`.

## 1. Vấn đề
Phát hiện khi làm E3 (`71-ket-qua-e3-chot-don-online.md` §4). Hai test trong `backend/tests-security/booking-flow.security.test.js` cần một lịch đặt **hôm nay**, vì server chỉ cho mở sân từ lịch của hôm nay (`BOOKING_WRONG_DAY`). Chi nhánh đóng cửa lúc 23:00, nên:

| Test | Khi chạy từ khoảng 21:00 giờ VN |
|---|---|
| "Vòng đời: đặt → xác nhận → mở sân → checkout" | Từ 23:00 tới 24:00 không đặt được khung nào → **đỏ** |
| "…lịch hôm nay lệch giờ → 409 rồi 201 khi có cờ" | Không còn khung "còn xa mà chưa qua" → phần 409/201 **tự bỏ qua** (`return`), test vẫn xanh mà không kiểm gì |

Job CI `backend-security` chạy vào 16:00–17:00 UTC sẽ đỏ dù code không có lỗi.

## 2. Đã sửa: luôn chạy ở giờ thật
Bản đầu tiên dời đồng hồ thêm 15 giờ khi chạy sau 21h. **Bạn đã bác bỏ cách này**, với lý do test có thể xanh trong khi lúc vận hành thật thì không được: test đang kiểm ban ngày dù thực tế đang là ban đêm. Bản hiện tại không dời đồng hồ nữa (commit `bcb4539`).

Hàm `todayBooking` dùng chung cho cả hai test:
1. **Thử đặt lịch hôm nay qua API, như quầy vẫn làm**, theo thứ tự giờ mà test cần.
2. **Nếu không đặt được khung nào:**
   - Khi khung cuối ngày (22–23) **đã qua thật**, tức từ 23:00, test kiểm API **từ chối đúng lý do** (`400` + "Khung giờ này đã qua…"). Đây chính là hành vi lúc vận hành thật.
   - Sau đó test lấy **một lịch đã được đặt từ sớm trong ngày**: khung đã kết thúc, không trùng lịch nào đang giữ chỗ, ghi thẳng vào DB như dữ liệu có sẵn mà quầy gặp ở ca tối.
   - Phần còn lại (xác nhận, mở sân có cờ lệch giờ, thu tiền, idempotent, chi nhánh khác…) đi qua API ở **giờ thật**.
3. **Không còn đường nào bỏ qua im lặng.** Không tìm được lịch nào thì test ném lỗi.

Test lệch giờ thì: ban ngày dùng khung còn hơn 60 phút nữa mới bắt đầu, đặt qua API. Buổi tối dùng lịch đặt từ sớm đã kết thúc (cũng là lệch giờ), rồi kiểm 409 → 201.

Riêng các mốc khuya cố định như 23:30, 23:59, 00:01, 00:30 và chơi qua 0h thì cần ấn định giờ, nên nằm trong file riêng `overnight.security.test.js` (§4). File đó đặt đồng hồ **vào đúng mốc khuya cần kiểm**, không dời ra khỏi giờ khuya.

## 3. Kiểm
DB thử `bd_e71d_sec_test`.

**Giờ thật** (khoảng 02:10 giờ VN): `booking-flow` đạt 57/57.

**Chạy như thể đang ở các mốc khác.** Tôi không thể chờ tới đúng 23h, nên dùng một file setup tạm (chỉ nằm trong scratchpad, không commit). File này cho **cả tiến trình**, gồm cả server, coi giờ hiện tại là mốc đã chọn, như khi thật sự chạy vào lúc đó. Test không biết mình đang bị giả lập.

| Mốc | `booking-flow` | Đường test đi (đối chiếu dòng trong DB) |
|---|---|---|
| 05:30 · 12:00 · 20:50 | 57/57 | Đặt qua API |
| 21:30 | 57/57 | Test lệch giờ: lịch đặt từ sớm 20:00 (đã kết thúc) |
| 22:30 | 57/57 | Test lệch giờ: lịch đặt từ sớm 21:00 |
| 23:05 · 23:45 | 57/57 | Cả hai test: API từ chối 22–23 vì đã qua, rồi lịch đặt từ sớm 22:00 → mở sân → thu tiền → `completed` |
| 23:20, bản **cũ** (trước E5) | **56/57**, đỏ "Vòng đời" | — |

Cả bộ test bảo mật (gồm `overnight`) đạt **319/319** ở giờ thật và 319/319 khi chạy như thể lúc 23:20 cùng ngày.
- Một lần tôi đặt mốc giả lập sang ngày 28 thì `audit` đỏ 1 test. Nguyên nhân là test đó ghi dữ liệu bằng `NOW()` của MySQL, mà đồng hồ MySQL không bị giả lập, nên lệch hai ngày với mốc tôi chọn. Đây là giới hạn của cách giả lập, không phải lỗi app.

## 4. Bổ sung: dò mọi tình huống quanh nửa đêm (theo yêu cầu "test all case để tìm lỗi")
File mới `backend/tests-security/overnight.security.test.js` chạy trên MySQL thật.
- Ngày thử D được chọn ngẫu nhiên trong khoảng 40–400 ngày tới, để các lần chạy không đè nhau. Lịch tạo ra được huỷ ở cuối.
- Tiền sân kỳ vọng được **tính tay**, không gọi lại `priceCalculator`.

| Nhóm | Ca thử | Kết quả |
|---|---|---|
| Đặt lịch qua đêm (nhân viên và khách, 9 × 2 ca) | 23:00→01:00, 22:00→00:00, 22:00→**24:00**, 23:59→00:59, 22:30→23:30, 23:00→23:59, 00:00→01:00, 22:00:00→22:00:30 (0 phút), 22:00→22:00 | ✅ Tất cả 400, không tạo lịch. Đối chứng: 22–23 ngày D và 05–06 ngày D+1 cùng sân đều đặt được |
| Sửa lịch thành qua đêm | endTime 01:00 · start > end · 23:00→01:00 · 24:00 · 22:00→23:30 | ✅ 400, lịch giữ nguyên. Dời sang ngày sau → 200 |
| Cài giờ mở cửa qua đêm | 22:00→02:00 · close 24:00 · cao điểm 22:00→02:00 | ✅ 400, setting không đổi |
| "Hôm nay" quanh nửa đêm | 23:30 ngày D · **00:30 ngày D+1, lúc UTC vẫn là ngày D** | ✅ Ngày tính theo giờ VN: khung 22–23 của D đã qua, D+1 đặt được, lưới ngày đúng |
| Cửa sổ 14 ngày của khách | 23:59 ngày D · 00:01 ngày D+1 | ✅ D+13 được, D+14 bị chặn. Sau 0h thì D+14 được |
| Chơi quá nửa đêm | Mở 22:30, thu 00:30 | ✅ Tính đủ 2 giờ. **Doanh thu vào ngày D+1**, ngày D không đổi |
| Chuyển sân qua đêm | Mở 21:30, chuyển 23:30, thu 00:30 | ✅ Tiền = đoạn sân cũ (có cao điểm) + đoạn sân mới |
| Mở sân sau giờ đóng cửa | Khách vãng lai lúc 23:30 | ℹ️ **Được phép**, vì giờ mở cửa chỉ áp cho đặt lịch. Test ghi lại hành vi này |
| Hỏi lịch trống bằng khung ngược hoặc qua đêm | hai API availability | 🐞 Tìm ra **E6**, sửa trên nhánh riêng (`71-ket-qua-e6-hoi-lich-trong.md`) |

## 5. Ảnh hưởng
Không đụng `src/`, migration, API hay giao diện. Test unit (`npm test`) không bị ảnh hưởng, vì các file này chỉ chạy trong `npm run test:security`.

## 6. Còn chờ bạn
- Duyệt rồi merge vào backup (E6 nằm trên nhánh cắt từ nhánh này).
- Mở sân sau giờ đóng cửa: giữ như hiện tại hay chặn.

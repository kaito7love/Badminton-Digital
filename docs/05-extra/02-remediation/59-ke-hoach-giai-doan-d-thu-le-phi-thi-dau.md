# Kế hoạch 59 — Giai đoạn D: mở lại Thi đấu, thu lệ phí online

Nhánh: `feat/giai-doan-d` (cắt từ backup `9edd1d9`). Trạng thái: **CHỜ DUYỆT** — chưa viết dòng code nào.
Lộ trình (`47-review-pm-du-an.md` mục 6) chỉ ghi giai đoạn D là "Mở lại Thi đấu — thu lệ phí online, v.v.". Kế hoạch này cụ thể hoá đúng một việc đó, vì nó khai thác trực tiếp thứ vừa làm ở giai đoạn C (VNPay) và là phần còn thiếu rõ nhất của khu thi đấu công khai. Gỡ lệnh đóng băng I2 chỉ trong phạm vi này.

## Hiện trạng (đã đọc code)
- Lệ phí hiện chỉ là **hằng số hiển thị ở frontend** (`FEE_PER_PERSON_VND = 200000`, `features/competition/lib/publicHub.js`) với chữ "thanh toán tại quầy". Service thi đấu (`services/competition-service`) **không có khái niệm tiền** — `tournaments`, `sessions`, `tournament_entries`, `session_signups` không có cột phí hay trạng thái thanh toán.
- Khách tự đăng ký (không cần nhân viên duyệt): giải qua `selfRegistration.js` (`registered_via = 'self'`), giao lưu qua `signupService.js` (`registered | waitlisted | attended | cancelled`, sức chứa `maxPlayers`, hàng chờ tự đôn). Rút chỉ được trước khi bốc thăm (`WITHDRAW_LOCKED`).
- Tiền sống ở **app chính** (hoá đơn, giao dịch, VNPay + IPN + `processWebhook` đã có). Hai hệ thống không chung DB — chỉ nói chuyện qua cổng `/api/v1/competition/*` (token ES256 ký lại mỗi request) và sự kiện có chữ ký.

## Thiết kế
Nguyên tắc: **tiền chỉ ở app chính, service chỉ biết "chỗ này đã giữ / đã xác nhận"**. Cách làm là **giữ chỗ có hạn rồi xác nhận khi tiền về** (cùng khuôn đặt sân chờ duyệt và đơn online chuyển khoản 30 phút) — không để khách trả xong rồi mới phát hiện hết chỗ.

```
Khách bấm "Đăng ký" (giải/giao lưu có phí)
 → service: tạo entry/signup trạng thái pending_payment, GIỮ chỗ (tính vào sức chứa), hết hạn sau 15 phút
 → app chính: tạo bản ghi phí (competition_fee_payments, pending) + hoá đơn, trả URL VNPay
 → khách trả → IPN (đường đã có) → app chính đánh dấu paid → gọi service xác nhận (pending_payment → registered)
 → quá hạn mà chưa trả: service tự nhả chỗ (đôn hàng chờ); app chính đóng bản ghi phí
```

### D1 — Service thi đấu: phí + giữ chỗ (làm và test **một mình**, không cần app chính)
- Migration: `tournaments.entry_fee`, `sessions.entry_fee` (VND mỗi người, số nguyên ≥ 0, mặc định 0 = miễn phí như hiện nay); `tournament_entries` và `session_signups` thêm trạng thái `pending_payment` + `hold_expires_at`.
- Giải/giao lưu `entry_fee = 0`: **hành vi y như cũ** (đăng ký ngay, không qua thanh toán) — có test chứng minh không đổi.
- Giữ chỗ tính vào sức chứa; hết hạn thì nhả và đôn hàng chờ (dùng lại cơ chế đôn có sẵn). Hết hạn quét theo nhịp riêng của service.
- API cho app chính gọi (scope riêng, không mở cho khách): xác nhận một giữ chỗ, huỷ một giữ chỗ. Xác nhận **idempotent**.
- Đôi (hai người một lần đăng ký): phí = số người × `entry_fee`; một giữ chỗ cho cả cặp.
- Staff đăng ký hộ ở quầy (`registered_via = 'staff'`) **không** qua thanh toán online — vẫn thu tại quầy như hiện nay.
- Giao diện nhân viên: ô "Lệ phí" khi tạo/sửa giải và buổi giao lưu.

### D2 — App chính: bản ghi phí + VNPay
- Bảng `competition_fee_payments` (tournament/session ref, người chơi ref, số tiền, trạng thái `pending|paid|expired|failed`, hoá đơn/giao dịch liên kết, hạn). Cổng chặn `POST …/entries` và `…/signup` của khách khi có phí: gọi service tạo giữ chỗ → tạo bản ghi phí + hoá đơn + giao dịch `provider = vnpay` → trả `{ paymentUrl }`.
- **Dùng lại** `PaymentService.processVnpayIpn` / `processWebhook` — thêm đúng một nhánh "hoá đơn này thuộc bản ghi phí thi đấu" để sau khi `paid` thì gọi service xác nhận. Không viết lại đường đổi trạng thái tiền.
- Tác vụ quét 5 phút: đóng bản ghi phí quá hạn (service tự nhả chỗ).
- **Trường hợp xấu đã tính trước:** khách trả đúng phút chót, IPN tới sau khi giữ chỗ đã hết hạn → thử giữ lại chỗ; hết chỗ thì bản ghi phí vào trạng thái `paid_unconfirmed`, ghi nhật ký kiểm toán và thông báo vào hộp thư nhân viên để **hoàn tiền thủ công tại quầy** (hoàn tiền qua cổng nằm ngoài phạm vi, như giai đoạn C).
- Postman trước, `docs:build` khớp; test bảo mật có DB (người khác không đọc/trả được giữ chỗ của mình, IPN lặp, sai số tiền, hết hạn, đôi).

### D3 — Giao diện khách + đi luồng thật
- Hộp thoại "Đăng ký giải" lấy phí **từ service** (bỏ hằng số 200.000đ), hiện hạn giữ chỗ + đếm ngược, nút "Thanh toán qua VNPay", trang kết quả (dùng lại `/thanh-toan/vnpay` nhận thêm loại "phí thi đấu"). Trang của tôi hiện "Chờ thanh toán / Đã đăng ký".
- Đi luồng thật trên Chrome (laptop + điện thoại): đăng ký có phí → sang cổng → quay về (khoá VNPay giả, mô phỏng IPN như M1) → thấy đã đăng ký; để hết hạn → chỗ nhả, người hàng chờ được đôn; giải miễn phí không đổi.

## Ngoài phạm vi (nói rõ)
Hoàn tiền qua cổng; mã giảm giá cho lệ phí; giá khác nhau theo trình độ/thành viên; thu phí trước cho đăng ký do nhân viên làm hộ; MoMo; chuyển cấu hình phí sang màn hình Cài đặt chung. Hai mục còn mở của lộ trình **không** nằm trong D này: N5 (i18n có trong phạm vi hay không — cần quyết định của bạn rồi sửa SRS), N6 (đo coverage).

## Rủi ro nói trước
- **Hai hệ thống, một giao dịch logic:** không có transaction chung; tính nhất quán dựa vào giữ chỗ có hạn + xác nhận idempotent + bản ghi `paid_unconfirmed` để người xử lý. Đây là phần dễ sai nhất, sẽ có test cho từng thứ tự sự kiện (trả trước/sau hạn, IPN lặp, service tạm ngưng giữa chừng — cổng đã có `COMPETITION_UNAVAILABLE`).
- **Khối lượng lớn nhất từ trước tới nay** (chạm service, app chính, frontend, 3 bảng/migration). Đề xuất duyệt và merge **từng mục** D1 → D2 → D3 như giai đoạn C.
- Vòng "trả tiền thật qua cổng sandbox" vẫn cần `TMN_CODE`/`HASH_SECRET` của bạn; không có thì kiểm bằng IPN tự ký như M1 và báo rõ.
- Service thi đấu có DB riêng — mỗi migration phải chạy được trên cả bản Render demo (`demo-reset.js` của service) và sao lưu/khôi phục cả hai DB (M2 giai đoạn C) vẫn đúng.

## Cách kiểm và báo cáo
Mỗi mục: test trước → `npm test` ở cả `backend/`, `services/competition-service/`, `frontend/`, `test:security`, lint, build, `docs:build` → đi luồng thật khi làm được → báo cáo `60-ket-qua-giai-doan-d.md` ghi rõ phần chưa kiểm thật. Chỉ merge vào `backup/main-truoc-giai-doan-a` sau khi bạn duyệt kết quả; **không đụng `main`, không push**.

## Quyết định cần chủ dự án
1. Có làm **thu lệ phí online** như trên không, hay bạn muốn D là việc khác (ví dụ chỉ N5/N6 và sửa lỗi khu thi đấu)?
2. Thời hạn giữ chỗ **15 phút** (như đặt sân chờ duyệt) hay 30 phút (như đơn online chuyển khoản)?
3. Phí đặt **theo từng giải/buổi** (nhân viên nhập khi tạo) như đề xuất, hay một mức chung cho cả chuỗi?

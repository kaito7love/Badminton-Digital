# Kết quả giai đoạn D (kế hoạch 59)

Nhánh `feat/giai-doan-d`. Trạng thái: **D1 xong, chờ duyệt**; D2, D3 chưa làm.

## D1 — Service thi đấu: lệ phí + giữ chỗ

### Đã làm (trong `services/competition-service`)
- Migration `20261121100001`: `entry_fee` (INT, mặc định 0) trên `tournaments` và `play_sessions`; bảng `registration_holds`.
- Module mới `hold` (không phụ thuộc module nào; `tournament` và `session` phụ thuộc nó, đã khai ở `check-boundaries`): tạo / xác nhận / nhả / quét hết hạn, resolver theo loại.
- Khách tự đăng ký giải hoặc buổi có phí → **giữ chỗ** (mặc định 15 phút, `HOLD_TTL_MINUTES`), chỗ giữ tính vào sức chứa (`registration.held`, `signup.held`, `spotsLeft` đã trừ), chi tiết công khai có `myHold`.
- API cho app chính, scope `hold:manage`: `GET /v1/holds/{id}`, `POST …/confirm` (idempotent; `confirmed` / `already_confirmed` / `late_confirmed`), `POST …/release`. Quét `hold-expiry` mỗi phút nhả chỗ và đôn người chờ.
- Nhân viên đặt lệ phí khi tạo / sửa giải và buổi qua API (`entryFee`); openapi và `docs/02` đã cập nhật.

### Khác với kế hoạch 59 (nói rõ)
1. **Bảng giữ chỗ riêng**, không thêm trạng thái `pending_payment` vào `tournament_entries` / `session_signups`: nhiều truy vấn lọc `status != 'withdrawn'`, thêm trạng thái sẽ đổi nghĩa chúng.
2. **Giải / buổi có phí hết chỗ → 409 `EVENT_FULL`, không vào hàng chờ** (không ai nên trả tiền để chờ). Hàng chờ cho người miễn phí và nhân viên đăng ký hộ giữ nguyên.
3. Ô nhập "Lệ phí" trên giao diện nhân viên **chưa làm** (để D3); D1 mới có API.

### Kiểm
- Test mới `registrationHolds.test.js` (service thật + MySQL thật): phí 0 không đổi; giải đơn; đôi cặp cố định (2 chỗ, phí ×2, `ALREADY_HELD`); buổi giao lưu; hết chỗ; hết hạn + đôn người chờ; xác nhận lặp; xác nhận trễ còn chỗ / hết chỗ (`HOLD_NO_SEAT`); nhả; khách rút khi đang giữ; quyền (khách, nhân viên, ẩn danh bị 403); tenant khác 404; nhật ký kiểm toán; lệ phí sai → 400.
- Sửa các test cũ khẳng định đúng tập khoá của phản hồi công khai (thêm `entryFee`, `held`).
- Lượt chạy toàn bộ service: 433 đạt, 14 lỗi — tất cả do các test cũ so khớp đúng-từng-khoá hoặc test mới sai kỳ vọng; đã sửa, chạy lại bốn file liên quan: 18 suite / 227 test đạt. `lint` sạch, `check-boundaries` đạt.
- **Chưa chạy lại toàn bộ service một lần nữa sau khi sửa** và chưa chạy `npm test` backend/frontend (D1 không đụng hai nơi đó).

### Chưa kiểm / còn hở
- Nhân viên đăng ký hộ một người đang có giữ chỗ: lúc xác nhận sẽ 409 `ALREADY_REGISTERED` (app chính sẽ coi là cần xử lý tay ở D2); chưa tự nhả giữ chỗ.
- Chưa có app chính gọi (D2) nên luồng tiền chưa chạy từ đầu đến cuối.

## D2 — App chính: bản ghi phí + VNPay (nhánh `feat/giai-doan-d2`)

### Đã làm
- Bảng `competition_fee_payments` (migration `20261121100001`) + model. Trạng thái: `pending → paid → confirmed`; `paid → paid_unconfirmed` (tiền đã nhận nhưng không xác nhận được chỗ); `pending → expired | cancelled`.
- **Nới ràng buộc hoá đơn**: `chk_invoices_one_source` đòi hoá đơn thuộc phiên sân HOẶC đơn bán lẻ; thêm cột `invoices.is_competition_fee` và cho phép hoá đơn lệ phí không thuộc hai loại đó (migration của D2, có `down`). Báo cáo doanh thu hiện chỉ tính theo phiên sân nên hoá đơn lệ phí **chưa vào báo cáo doanh thu** (chưa quyết định có nên vào).
- Cổng `/api/v1/competition/me/tournaments/:id/entries` và `…/sessions/:id/signup`: khi service trả `myHold` của chính khách, cổng lập hoá đơn + giao dịch VNPay + bản ghi phí và thêm `data.payment` (kèm `paymentUrl`, hạn = hạn giữ chỗ). Gọi lại cùng giữ chỗ trả đúng bản ghi cũ. VNPay chưa cấu hình → 400 và **nhả giữ chỗ**. Khách rút (DELETE) → đóng khoản `pending`.
- Đường tiền **dùng lại** `processVnpayIpn` / `processWebhook`: thêm một câu lệnh đánh dấu `paid` cùng giao dịch, rồi sau commit gọi `POST /holds/:id/confirm` của service bằng token scope `hold:manage` (sub `bd:core`). IPN lặp → 02, không gọi xác nhận lần nữa.
- Tác vụ quét 5 phút: đóng khoản quá hạn (+ ân hạn 2 phút cho IPN trễ); thử lại xác nhận cho khoản `paid` mà service chưa nhận (tối đa 12 lần ≈ 1 giờ rồi chuyển đối soát).
- Route mới: khách `GET /competition-fees/:id`, `POST /competition-fees/:id/vnpay-url`; quầy `GET /competition-fees/reconciliation`, `POST /competition-fees/:id/resolve-refunded` (admin / quản lý, theo chi nhánh; chỉ đánh dấu đã hoàn tiền tay — không hoàn qua cổng). Có trong Postman (thư mục 28) và `docs:build` khớp 135 route.

### Kiểm
- Test mới `tests-security/competition-fees.security.test.js` (app thật + MySQL thật + một competition-service GIẢ ghi lại lời gọi/token): 18 test — lập hoá đơn/URL, gọi lại, đồng đội không bị lập phí, buổi giao lưu, VNPay tắt → nhả giữ chỗ, scope `hold:manage`, IPN đủ/lặp/sai tiền/thất bại, trả trong ân hạn, `HOLD_NO_SEAT` và `HOLD_RELEASED` → đối soát (nhật ký + danh sách theo chi nhánh + quyền), service tạm ngưng rồi quét thử lại, hết hạn + IPN muộn bị từ chối, khách rút, quyền xem khoản của mình, trang quay về.
- `npm run test:security` 255/255 (12 suite); `npm test` backend 1049/1049; eslint sạch; `docs:build` khớp.

### Chưa kiểm / còn hở
- **Chưa chạy với competition-service THẬT** và chưa gán scope `hold:manage` ở phía service thật: test dùng service giả nên chưa chứng minh service thật chấp nhận token của app chính (đây là việc đầu tiên của D3 khi đi luồng thật).
- Chưa thử VNPay sandbox thật (như giai đoạn C).
- Nhân viên đăng ký hộ người đang giữ chỗ → xác nhận 409 → vào đối soát (như đã ghi ở D1).
- Hoá đơn lệ phí chưa nằm trong báo cáo doanh thu; chưa có giao diện (D3).

## D3 — Giao diện khách + nhân viên + đi luồng thật (nhánh `feat/giai-doan-d3`)

### Đã làm
- **Bỏ hằng số 200.000đ**: lệ phí lấy từ `entryFee` của giải / buổi (service). Thẻ, trang giải, lưới thông tin, hộp thoại đăng ký đều theo số này; `0` = "Miễn phí" và không nhắc VNPay. Hộp thoại có phí: "Lệ phí: 2 × 50.000đ = 100.000đ… giữ chỗ 15 phút rồi thanh toán qua VNPay", nút **"Giữ chỗ & thanh toán"**.
- **Giữ chỗ chờ thanh toán** (`components/public/HoldPay.jsx`, logic thuần `lib/holdPay.js`): sau khi đăng ký hiện hộp thoại số tiền + **đếm ngược** + **"Thanh toán qua VNPay"** (chỉ chuyển tới `https://*.vnpayment.vn`); tải lại trang thì khung đăng ký tự tìm khoản đang chờ trả (`GET /competition-fees/mine`, route thêm ở D3, có Postman + test bảo mật) và hiện lại đếm ngược; nút **"Bỏ giữ chỗ"**; hết hạn thì ẩn nút trả. Giải / buổi có phí hết chỗ: không có "danh sách chờ", chỉ giải thích (khớp quy tắc service). Đồng đội được thêm vào (không phải chủ giữ chỗ) không thấy khung trả.
- **Trang quay về `/thanh-toan/vnpay`** nhận khoản lệ phí: đã đăng ký → "Bạn đã được đăng ký: <tên giải>" + nút về trang giải; tiền về mà service chưa nhận → "đang xác nhận" (hỏi lại); `paid_unconfirmed` → "Đã nhận tiền nhưng chưa giữ được chỗ — liên hệ quầy để được hoàn tiền".
- **Nhân viên**: ô **"Lệ phí mỗi người (đ)"** ở form tạo giải và tạo / sửa buổi giao lưu (trống = miễn phí, nhận `200.000`/`200,000`, tối đa 50 triệu); trang mới **`/competition/fees`** ("Lệ Phí Online" ở menu, thẻ ở trang Thi đấu): lọc theo trạng thái, khoản **Cần hoàn tiền** kèm tên + SĐT khách, hoá đơn, lý do; admin / quản lý bấm "Đã hoàn tiền" (ghi chú tuỳ chọn), nhân viên chỉ xem.
- Phát hiện khi đi luồng: rút khỏi giải đã trả phí **không hoàn tiền tự động** → hộp thoại rút nay nói rõ và dẫn tới quầy.

### Đi luồng thật (service thi đấu THẬT + backend + Vite, DB riêng `bd_d3_walk` / `comp_d3_walk`, khoá VNPay giả, IPN tự ký như M1)
1. Khách demo vào giải đơn có phí 50.000đ (service trả `entryFee`), bấm "Giữ chỗ & thanh toán" → hộp thoại "còn 15:00", **service thật nhận token `hold:manage` của app chính** (điều D2 chưa chứng minh được). Tải lại trang: đếm ngược 14:46, "Còn 2/8 chỗ" (chỗ giữ được tính).
2. IPN hợp lệ → khoản `confirmed`, danh sách chính thức 5 → 6, `held` 0; trang quay về báo "Thanh toán thành công — Bạn đã được đăng ký"; trang giải hiện "BẠN" + "Rút khỏi giải".
3. Điện thoại 375px: giữ chỗ buổi giao lưu 30.000đ — hộp thoại gọn, không tràn.
4. **Chạy đua thật**: buổi đầy (8/8), hộp giữ chỗ hết hạn, IPN tới trễ trong ân hạn → service thật trả `HOLD_NO_SEAT` → khoản `paid_unconfirmed`; khách thấy trang "Đã nhận tiền nhưng chưa giữ được chỗ"; admin thấy ở `/competition/fees` kèm lý do, bấm "Đã hoàn tiền" → khoản đóng.
5. "Bỏ giữ chỗ" → khoản `cancelled`, chỗ nhả (`held` 1 → 0). Hết hạn giữ chỗ → service nhả chỗ ngay (`held` 0), và tác vụ quét 5 phút của app chính đóng khoản `pending` quá hạn thành `expired` (đo thật: ~4 phút sau khi ép hết hạn, đúng nhịp quét).
6. Giải / buổi **miễn phí** không đổi: đăng ký vào thẳng danh sách, không có `payment`, không tạo khoản phí.

### Kiểm
- Frontend: Vitest 629/629 (thêm `holdPay.test.js`, test thẻ/khung/hộp thoại có phí, `returnState` cho lệ phí, `parseEntryFee`, body tạo giải / buổi có `entryFee`), build đạt, eslint 0 lỗi (21 cảnh báo có sẵn).
- Backend: thêm test `GET /competition-fees/mine` (chỉ của mình, lọc, 400 / 403 / 401) → `competition-fees.security.test.js` 19/19; `npm run test:security` 256/256 (12 suite); `npm test` backend 1049/1049; eslint sạch; `docs:build` khớp 136 route.

### Chưa kiểm / còn hở
- **Chưa có VNPay sandbox thật** (không có `TMN_CODE`/`HASH_SECRET` của chủ dự án): nút "Thanh toán qua VNPay" chỉ kiểm được tới việc URL đúng (https, `sandbox.vnpayment.vn`, số tiền ×100, hạn = hạn giữ chỗ); chưa bấm sang trang cổng thật.
- Chưa có hoàn tiền qua cổng; rút giải đã trả không tự hoàn (đã cảnh báo trên giao diện).
- Hoá đơn lệ phí chưa vào báo cáo doanh thu (như D2). Nhân viên đăng ký hộ người đang giữ chỗ → 409 → đối soát (như D1).
- Trang "Giải của tôi" (`/my-tournaments`) chưa hiện riêng trạng thái "Chờ thanh toán" — trạng thái nằm ở trang giải / buổi.
- Giải đôi có phí (2 người, đồng đội chưa có tài khoản) mới kiểm bằng test service / bảo mật, chưa đi tay trên Chrome.

## Kế hoạch 61 — lấp chỗ hở của giai đoạn D (nhánh `feat/ke-hoach-61-lap-cho-ho-giai-doan-d`)

Đính chính: báo cáo D ghi "hoá đơn lệ phí chưa vào báo cáo doanh thu" — thực tế doanh thu theo kỳ, dashboard và file xuất (đều đọc `payments.status = 'paid'`) đã tính lệ phí đã trả và loại khoản đã hoàn. Chỉ tab "Nguồn doanh thu" (đọc `invoice_lines`) gộp lệ phí vào nhóm "Khác". Hoãn M4 (hoàn tiền qua cổng) theo quyết định của chủ dự án.

- **M1 — nguồn doanh thu "Lệ phí thi đấu".** `ReportService.getRevenueBreakdown`: dòng của hoá đơn `is_competition_fee = 1` thành nguồn `competition_fee`; hoá đơn lệ phí chỉ tính khi `status = 'paid'` (đang chờ trả = `issued`, hết hạn / đã hoàn = `void` đều không tính — phần này trước đây không lọc theo trạng thái nên lệ phí chưa trả sẽ bị tính nhầm nếu chỉ đổi nhãn). Tab báo cáo có nhãn mới. Test bảo mật DB (`competition-fees.security.test.js`, test thứ 20): chờ trả → không đổi; trả → +50.000; tiền về nhưng mất chỗ → vẫn tính; quản lý đánh dấu hoàn tiền → rút ra. Thật: gọi `GET /reports/revenue-breakdown` trên backend thử bằng admin → `competition_fee 150.000đ, 3 dòng`, khớp tổng dòng hoá đơn `paid` trong DB. Chưa mở tab báo cáo bằng Chrome (nhãn là hằng số trong bản đồ nhãn).
- **M2 — "Chờ thanh toán" ở `/my-tournaments`.** `lib/holdPay.js#myFeeNotices` chia khoản lệ phí thành chờ trả (còn hạn) / đã nhận tiền đang xác nhận / cần hoàn tiền; `FeeNotices` ở đầu trang hiện thẻ có đếm ngược + nút VNPay + liên kết sang trang giải để bỏ giữ chỗ. Khoản hết hạn, đã xác nhận, huỷ không hiện; tải khoản lỗi không làm hỏng trang. Vitest (`holdPay.test.js`, `public-ui.test.jsx`). Thật trên Chrome: đăng ký giải đôi có phí → sang `/my-tournaments` thấy thẻ "Chờ thanh toán — còn 14:52 — 100.000đ (2 người)"; sau IPN thẻ biến mất và giải nằm trong danh sách đăng ký. Chưa chụp màn hình điện thoại cho thẻ mới (dùng lại `HoldPayCard compact` đã kiểm ở D3).
- **M3 — giải đôi có phí, đồng đội chưa có tài khoản.** Đi thật: hộp thoại ghi "Lệ phí 2 × 50.000đ = 100.000đ"; sau khi giữ chỗ trang giải hiện "Hết chỗ" (8 + 2 chỗ giữ = 10/10); IPN → khoản `confirmed`, hoá đơn và giao dịch `paid`, `registration_holds` `confirmed` (2 chỗ), giải 8 → 10 người. **Chưa đi tay** trường hợp đồng đội có tài khoản (chỉ có test tự động).
- Phát hiện nhỏ: mô tả của giải seed demo vẫn ghi "Lệ phí thanh toán tại quầy" và "hết chỗ thì vào danh sách chờ" — là dữ liệu seed, không phải code; cần sửa tay ở form giải nếu bật phí cho giải đó.

Kiểm lại toàn bộ: frontend Vitest 632/632, ESLint 0 lỗi; backend Jest 1049/1049, `test:security` 12 suite / 257 test (DB `bd_b2_test`), `docs:build` 136 route, ESLint backend sạch.

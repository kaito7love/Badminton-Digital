# Kết quả kế hoạch 57 — Giai đoạn C (hướng portfolio)

Nhánh `feat/giai-doan-c-thanh-toan-sandbox`. Báo cáo được viết dần theo từng mục: **M1 xong (dưới đây)**, M2 và M3 chưa làm.

## M1 — Thanh toán VNPay cho đơn hàng cửa hàng online

### Đã làm
- **Lõi thuần** `backend/src/utils/vnpay.js`: dựng URL thanh toán (HMAC-SHA512, tham số sắp xếp và mã hoá URL đúng kiểu VNPay 2.1.0), kiểm chữ ký bằng `timingSafeEqual`, đổi số tiền ×100, mã `vnp_TxnRef` mỗi lần thử một mã mới (`<số hoá đơn>-<mốc base36>`), bảng mã trả lời IPN (`00/01/02/04/97/99`).
- **Cấu hình fail-closed** (`paymentConfig.getVnpayConfig`): bật khi đủ `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` (≥ 32 ký tự), `VNPAY_RETURN_URL`; `VNPAY_URL` mặc định là **cổng sandbox**. Thiếu → chọn VNPay bị 400, IPN/return bị 503. `/public/branches` có thêm cờ `vnpayEnabled`.
- **API** (đã vào Postman, `docs:build` khớp 1-1 với 131 route):
  - `POST /my-orders/:id/vnpay-url` — khách, chỉ đơn của mình (đơn người khác → 404), đơn còn mở + giao dịch còn chờ + chưa quá hạn (không thì 409); hạn của cổng = hạn 30 phút của đơn.
  - `GET /payments/vnpay/ipn` — **nơi duy nhất** đổi đơn sang đã trả. Kiểm: chữ ký và mã website (97) → hoá đơn thuộc cổng VNPay (01) → số tiền (04, ghi `payment.webhook_rejected`) → đã xác nhận (02) → cổng báo thất bại (00, ghi `payment.vnpay_declined`, đơn giữ `open`). Phần đổi trạng thái tiền **dùng lại `processWebhook`**, nên vẫn khoá dòng, chặn dùng lại mã giao dịch, không hồi sinh đơn đã huỷ, cộng điểm khách đúng một chỗ.
  - `GET /payments/vnpay/return` — chỉ kiểm chữ ký và trả trạng thái **thật từ DB** (`paid`), không tin tham số trên URL.
- **Đặt đơn**: `paymentMethod: 'vnpay'` được lưu là `transfer` + `Payment.provider = 'vnpay'` (không đổi ENUM, không migration); đơn VNPay không có QR VietQR.
- **Frontend**: lựa chọn "Thanh toán qua VNPay" ở trang xác nhận đơn (chỉ hiện khi chi nhánh báo `vnpayEnabled`) → đặt xong chuyển thẳng sang cổng; thẻ "Thanh toán qua VNPay" + đếm ngược ở trang đơn để thử lại; trang kết quả `/thanh-toan/vnpay` (đang xác nhận → tự hỏi lại mỗi 3 s tối đa 10 lần → thành công / thất bại có lý do / không xác minh được). Chỉ chuyển hướng tới `https://*.vnpayment.vn`.
- Tài liệu: `CLAUDE.md`, `DeploymentGuide.md` (bảng biến môi trường + IPN URL), `backend/.env.example`.

### Kiểm chứng
| Kiểm tra | Kết quả |
|---|---|
| Backend `npm test` | 998/998 (66 file; thêm `vnpay.test.js` 14 test, trong đó chữ ký so với **vector tính độc lập bằng Python**) |
| `test:security` | 236/237 — 19 test mới `payments.vnpay.security.test.js` đều qua (chạy lại hai lần liên tiếp vẫn qua); 1 test cũ `booking-flow` (vòng đời đặt → checkout) **gãy vì giờ chạy**, xem "Chưa chắc / giới hạn" |
| Frontend vitest | 596/596 (thêm 15 test `vnpayFlow`) |
| Lint | 0 lỗi, 21 cảnh báo (không đổi) |
| `docs:build` | 131 route, khớp 1-1 |
| Build frontend | thành công |

**Đi luồng thật trên Chrome** (`57-anh/m1-vnpay-luong-that.js`, log `m1-log.json`, 11 ảnh `m1-*.png`; laptop 1366×900 và điện thoại 390×844), backend chạy code nhánh với khoá VNPay giả:
1. Trang xác nhận đơn có lựa chọn VNPay; chọn và đặt → trình duyệt **thật sự rời sang `sandbox.vnpayment.vn`**; URL gửi đi **ký đúng** (kiểm lại bằng cùng khoá), số tiền ×100 đúng, `vnp_ReturnUrl` đúng, hạn thanh toán = hạn 30 phút của đơn.
2. Trang đơn: có nút VNPay + đếm ngược, không có QR VietQR; bấm nút → sang cổng lần nữa với mã tham chiếu **mới**.
3. Quay về với mã 24 (khách huỷ ở cổng) → "Thanh toán chưa thành công" + lý do, đơn vẫn `open`.
4. Quay về thành công khi IPN chưa tới → "Đang xác nhận"; sau khi IPN tới trang **tự** đổi sang "Thanh toán thành công", đơn `paid`; gửi IPN lần hai → `02`.
5. Trang đơn sau khi trả: không còn nút, hiện đã thanh toán.
6. URL quay về bị sửa số tiền → "Không xác minh được kết quả", không lộ nút xem đơn.
7. Điện thoại: lựa chọn VNPay và trang đơn hiển thị đúng, không tràn ngang.
Bắt được và đã sửa trong lúc làm: ô lựa chọn chưa cuộn tới trong ảnh; nhãn "Giao dịch: Chuyển khoản" ở trang đơn VNPay nay ghi "VNPay".

### Chưa chắc / giới hạn (nói thẳng)
- **Khoá VNPay trong mọi lần thử là khoá giả.** Cổng sandbox thật trả "Không tìm thấy website" vì mã website giả — điều này **chứng minh URL đi đúng chỗ nhưng chưa chứng minh VNPay chấp nhận chữ ký của mình**. Chữ ký đã khớp vector độc lập và đúng tài liệu 2.1.0, nhưng vòng "trả tiền thật trên cổng sandbox" **chỉ làm được khi có `TMN_CODE` + `HASH_SECRET` sandbox của chủ dự án**. Phần quay về/IPN do script **tự ký** bằng khoá giả để mô phỏng điều VNPay gửi.
- **IPN thật cần địa chỉ công khai** (`localhost` VNPay không gọi vào được) — chỉ bản Render demo nhận được; chưa thử.
- **CSP chưa thử trong bản production**: Vite dev không gắn CSP của backend; chuyển trang sang domain khác bằng `location.assign` không bị CSP chặn theo lý thuyết, nhưng chưa quan sát trên bản build chạy sau backend.
- **Test cũ `booking-flow` gãy vì giờ chạy (khả năng cao, chưa chứng minh):** test tìm khung giờ còn trống **của hôm nay** từ 22:00 xuống 05:00; lúc chạy đã gần 23:30 (giờ đóng cửa 23:00) nên mọi khung đều "đã qua". Mã VNPay không đụng tới đặt sân. Cần chạy lại ban ngày để xác nhận.
- Hoàn tiền qua cổng **chưa làm** (đã nêu ở kế hoạch). Đặt sân online vẫn trả tại quầy.
- Không có giới hạn tốc độ riêng cho hai route VNPay công khai (như webhook hiện có); mỗi request đều phải có chữ ký đúng mới làm gì được.

## M2, M3
Chưa làm.

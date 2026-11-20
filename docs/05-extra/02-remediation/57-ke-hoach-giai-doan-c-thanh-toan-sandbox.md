# Kế hoạch 57 — Giai đoạn C (hướng portfolio): thanh toán VNPay sandbox + sao lưu/khôi phục + lỗi hiện ra được

Nhánh: `feat/giai-doan-c-thanh-toan-sandbox` (cắt từ backup `82956df`). Trạng thái: **CHỜ DUYỆT** — chưa viết dòng code nào.
Mục tiêu đã chốt với chủ dự án: **portfolio xin việc**. Vì vậy thứ tự là: cái nhìn thấy được trong demo (I1) → cái chứng minh tay nghề vận hành (N4, N2) → ghi chú (N3).

## Hiện trạng liên quan
- Thanh toán online hiện chỉ có **chuyển khoản VietQR + webhook** (`PaymentService.processWebhook`, secret ở header, khớp số tiền, nhật ký `payment.webhook_rejected`). Đơn online chuyển khoản tự huỷ sau 30 phút (`OnlineOrderService.isPaymentExpired`).
- `Payment` đã có `provider`, `providerReference`, `amount`, `status` (pending/paid/failed/cancelled/refunded) — **đủ chỗ để gắn VNPay mà không đổi ENUM** (giữ `method = 'transfer'`, `provider = 'vnpay'`).
- Chưa có Sentry, log backend là `console`, chưa có quy trình sao lưu đã diễn tập.

## M1 — VNPay sandbox cho đơn hàng online (I1)
Phạm vi: **đơn hàng cửa hàng online** (`/cart` → `/orders/:id`), vì đã có vòng đời "open → thanh toán trong 30 phút → tự huỷ". Đặt sân online vẫn trả tại quầy (không đổi nghiệp vụ đặt sân).

Việc làm:
1. `utils/vnpay.js` (thuần, có test): dựng URL thanh toán (tham số sắp xếp theo khoá, `vnp_SecureHash` = HMAC-SHA512, mã hoá URL đúng kiểu VNPay) và kiểm chữ ký phản hồi bằng `timingSafeEqual`. Test bằng vector tự tính và các trường hợp sai chữ ký / sai số tiền / thiếu tham số.
2. `utils/paymentConfig.js`: thêm `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` (≥ 32 ký tự), `VNPAY_URL`, `VNPAY_RETURN_URL`. **Không đủ biến → VNPay tắt** (cùng triết lý fail-closed của chuyển khoản: chọn VNPay trả 400).
3. API (đều vào `postman/` trước, `docs:build` phải khớp):
   - `POST /online-orders/:id/vnpay-url` (khách, chỉ đơn của mình, đơn `open`, chưa quá hạn) → trả URL chuyển hướng.
   - `GET /payments/vnpay/ipn` (công khai, VNPay gọi máy chủ → máy chủ): kiểm chữ ký, kiểm `vnp_Amount` (VNPay nhân 100) khớp hoá đơn, **idempotent** (gọi lại không trả hai lần), trả đúng mã `RspCode` mà VNPay yêu cầu (`00`/`01`/`02`/`04`/`97`/`99`). Dùng lại logic `processWebhook` bên trong để chỉ có **một** chỗ đổi trạng thái tiền.
   - `GET /payments/vnpay/return` (trình duyệt khách quay về): chỉ **hiển thị** kết quả, không tin tham số để đổi trạng thái — trạng thái do IPN quyết; trang đơn tự tải lại.
4. Frontend: thêm lựa chọn "Thanh toán qua VNPay" ở giỏ hàng, nút "Thanh toán lại" trên trang đơn khi đơn còn `open`, trang kết quả quay về.
5. Bảo mật (có test trong `tests-security/`): sai chữ ký → bị từ chối + ghi nhật ký; IPN gửi lặp; đổi số tiền; đơn của người khác (404); đơn đã huỷ/quá hạn; CSP cho phép chuyển hướng sang domain sandbox (chuyển hướng không bị CSP chặn, nhưng sẽ kiểm tra thật).
6. Hoàn tiền: **chưa làm** (nằm ngoài M1; VNPay sandbox hoàn tiền cần API riêng). Ghi rõ là giới hạn.

**Điều kiện bên ngoài (cần chủ dự án):** đăng ký tài khoản merchant sandbox miễn phí của VNPay để lấy `TMN_CODE` + `HASH_SECRET`. Nếu chưa có, tôi vẫn làm xong phần mã + test chữ ký bằng khoá giả; còn "test thật qua cổng sandbox trên trình duyệt" sẽ **chờ có khoá**, và báo cáo sẽ ghi rõ phần nào chưa kiểm thật.
Việc IPN cần địa chỉ công khai: với `localhost` VNPay không gọi vào được → test IPN bằng cách tự gửi request ký đúng (mô phỏng), còn bản Render demo mới nhận IPN thật.

## M2 — Sao lưu và khôi phục có diễn tập (N4)
1. Script `backend/scripts/backup-db.js` (`mysqldump` qua biến môi trường, nén gzip, tên theo ngày, giữ N bản gần nhất, bao gồm cả DB thi đấu nếu có) và `restore-db.js` (từ chối khôi phục vào DB đang có dữ liệu trừ khi truyền cờ xác nhận rõ ràng).
2. **Diễn tập thật:** sao lưu DB `bd_b2_test` → khôi phục sang DB mới → so số dòng từng bảng + chạy `test:security` trên DB đã khôi phục. Ghi số liệu vào báo cáo.
3. Cập nhật `DeploymentGuide.md` mục 7 (quy trình, lịch, kiểm tra bản sao lưu, mất bao nhiêu dữ liệu tối đa) và checklist mục 10.

## M3 — Lỗi hiện ra được + log có cấu trúc (N2) và ghi chú một-instance (N3)
1. Backend: `pino` (JSON, có `requestId`, che `authorization`/mật khẩu/token); thay `console.*` ở `server.js`, `errorHandler`, các job nền. Sentry **chỉ bật khi có `SENTRY_DSN`**, lọc PII (không gửi body, header, số điện thoại) — mặc định tắt nên không đổi hành vi hiện tại.
2. Frontend: Sentry tương tự, bật bằng `VITE_SENTRY_DSN`; CSP thêm host Sentry **chỉ khi** cấu hình.
3. Chứng minh thật: gây một lỗi 500 có chủ đích trên bản chạy thử và chụp sự kiện đến Sentry — **cần tài khoản Sentry miễn phí + DSN của chủ dự án**; không có thì chỉ kiểm bằng transport giả và báo rõ.
4. N3: một đoạn "giới hạn chạy một instance" trong `DeploymentGuide.md` (limiter, SSE, job quét 5 phút nằm trong RAM của tiến trình), kèm hướng khắc phục (`GET_LOCK`, worker riêng). Không viết code.

## Ngoài phạm vi (nói rõ để khỏi hiểu nhầm)
Hoàn tiền qua cổng, OTP số điện thoại, MoMo (làm VNPay trước, MoMo cùng khuôn nếu muốn sau), màn hình Cài đặt chính sách, đóng gói lại phần thi đấu, xoá cột `users.refresh_token` cũ.

## Cách kiểm và báo cáo
Từng mục một: viết test → chạy `npm test`, `test:security`, vitest, lint, build, `docs:build` → **đi luồng thật bằng trình duyệt** (laptop + điện thoại) khi có thể → báo cáo `58-ket-qua-giai-doan-c.md` có bằng chứng và **ghi rõ phần chưa kiểm thật**. Chỉ merge vào `backup/main-truoc-giai-doan-a` sau khi chủ dự án duyệt kết quả; **không đụng `main`, không push**.

## Thứ tự và quyết định cần chủ dự án
Thứ tự đề xuất: M1 → M2 → M3 (mỗi mục một commit, duyệt từng mục).
Cần bạn trả lời trước khi làm M1:
1. Bạn đã/chịu đăng ký **VNPay sandbox** chưa? (Chưa thì tôi làm mã trước, test thật qua cổng để sau.)
2. Phạm vi M1 chỉ **đơn hàng cửa hàng** như trên, đúng ý chưa? (Đặt sân online trả trước là việc lớn hơn nhiều: phải giữ chỗ trong lúc chờ tiền.)
3. Sentry/pino (M3) có đáng đưa vào giai đoạn này không, hay chỉ làm M1 + M2?

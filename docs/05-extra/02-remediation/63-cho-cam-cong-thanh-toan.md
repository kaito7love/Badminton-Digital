# Chỗ cắm cổng thanh toán (kế hoạch 63, M0)

Tình trạng hiện tại: **chưa tích hợp cổng thật**. Mã VNPay có sẵn nhưng **tắt** cho tới khi đủ biến môi trường; giao diện vẫn hiện đủ luồng thanh toán, chỉ **khoá nút trả** kèm lời giải thích. Tài liệu này ghi rõ "bật cổng" và "thêm cổng mới" cần chạm vào đâu.

## Khi cổng tắt, người dùng thấy gì
| Chỗ | Hành vi |
|---|---|
| Thanh toán đơn cửa hàng (`/checkout`) | Luôn hiện 3 lựa chọn. "Chuyển khoản trước" và "VNPay" mờ, nhãn **Chưa khả dụng**, không chọn được; mặc định tiền mặt tại quầy. Dữ liệu từ `GET /public/branches` (`transferEnabled`, `vnpayEnabled`). |
| Đăng ký giải / buổi có lệ phí | Hộp đăng ký và khung buổi vẫn hiện số tiền và bước thanh toán; nút **"Thanh toán VNPay (chưa khả dụng)"** bị khoá + dòng 🔒 dẫn tới quầy (nhân viên đăng ký hộ, thu tiền mặt). Dữ liệu từ `GET /competition/status` → `paymentsEnabled`. |
| Giải / buổi miễn phí | Không bao giờ bị khoá. |
| Gọi thẳng API khi cổng tắt | 400 với `code: "PAYMENT_UNAVAILABLE"` (đơn: `assertVnpayEnabled`/`assertTransferEnabled`; lệ phí: giữ chỗ được nhả rồi trả cùng mã). IPN / return trả 503. |
| Trang `/thanh-toan/vnpay` | Vẫn dựng; khi không xác minh được thì hiện "Chưa kiểm tra được kết quả" kèm liên kết sang đơn. |
| Phía nhân viên | Thanh toán sân / POS / đơn online bằng tiền mặt, huỷ hoá đơn, đối soát lệ phí, báo cáo doanh thu — không phụ thuộc cổng. |

## Bật VNPay (đã viết sẵn)
Đặt đủ ba biến cho backend: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` (≥ 32 ký tự), `VNPAY_RETURN_URL` (`VNPAY_URL` mặc định sandbox). Thiếu một thứ là tắt (`utils/paymentConfig.js#getVnpayConfig`). Không cần đổi giao diện: các cờ trên tự bật. Việc còn lại là phần **chỉ làm được với khoá thật**: đi vòng trả tiền trên cổng sandbox, IPN từ địa chỉ công khai, hoàn tiền qua cổng (xem `58-ket-qua-giai-doan-c.md`, `61-ke-hoach-lap-cho-ho-giai-doan-d.md` M4).

## Thêm một cổng mới (ví dụ MoMo) cần chạm vào đâu
1. **Cấu hình**: thêm `getXxxConfig` / `isXxxEnabled` / `assertXxxEnabled` vào `backend/src/utils/paymentConfig.js` (cùng triết lý fail-closed; `assert*` ném lỗi mang `errorCode = 'PAYMENT_UNAVAILABLE'`).
2. **Một nơi duy nhất đổi trạng thái tiền**: `PaymentService.processWebhook` (khoá dòng, cộng điểm khách, ghi nhật ký). Cổng mới chỉ **xác minh chữ ký + đối chiếu số tiền** rồi gọi hàm này, như `processVnpayIpn` (`PaymentService.js`). Đừng cập nhật `payments`/`invoices` ở chỗ khác.
3. **Route**: IPN và return trong `routes/paymentRoutes.js` (bọc bằng middleware fail-closed kiểu `vnpayConfigured`); thêm vào `postman/badminton_api_collection.json` trước (`npm run docs:build` chặn nếu lệch).
4. **Đơn cửa hàng**: `OnlineOrderService.placeOrder` (nhánh `isGateway`, lưu `Payment.provider`) và route lấy URL thanh toán (`POST /my-orders/:id/vnpay-url` làm mẫu).
5. **Lệ phí thi đấu**: `integrations/competition/feeService.js` (`onHoldCreated`, `payUrl`) + `competitionFeeRoutes.js`.
6. **Giao diện**: thêm lựa chọn vào `PayOption` trong `pages/Cart/CheckoutPage.jsx` (cờ bật lấy từ `PublicCatalogService` ~ dòng 312), và `paymentsEnabled` trong `gateway.js` (`/competition/status`) nếu cổng mới dùng cho lệ phí. Khoá nút dùng sẵn `lib/holdPay.js#paymentLocked`.
7. **CSP**: nếu trình duyệt phải gọi origin của cổng, thêm vào `CSP_DIRECTIVES` (`utils/securityHeaders.js`) và `docker/nginx.conf`; chuyển trang bằng `location.assign` tới cổng không bị CSP chặn.
8. **Test**: mô phỏng IPN tự ký như `backend/tests-security/payments.vnpay.security.test.js`; bảo đảm tắt cổng thì mọi lối vào trả `PAYMENT_UNAVAILABLE`/503.

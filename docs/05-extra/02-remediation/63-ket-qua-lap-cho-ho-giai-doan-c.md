# Kết quả kế hoạch 63 — Lấp chỗ hở giai đoạn C

Nhánh `feat/ke-hoach-63-lap-cho-ho-giai-doan-c`. Theo chủ dự án: **chưa tích hợp cổng thanh toán**, nhưng giao diện và luồng vẫn đầy đủ. Làm M0 + M1 + M2 + M3; M4 (hoàn tiền qua cổng) và MoMo hoãn.

## M0 — Hiện đủ luồng thanh toán, khoá nút trả khi cổng tắt
**Đã làm**
- Backend: lỗi "cổng tắt" mang mã cố định `PAYMENT_UNAVAILABLE` (trước đây là 400 trơn); `GET /competition/status` thêm `paymentsEnabled` để giao diện biết.
- Checkout: luôn hiện đủ 3 cách trả; chuyển khoản/VNPay mờ, nhãn "Chưa khả dụng", không chọn được; mặc định tiền mặt (trước đây giấu hẳn).
- Giải/buổi có phí: hộp đăng ký và khung buổi vẫn hiện số tiền; nút "Thanh toán VNPay (chưa khả dụng)" khoá + dòng 🔒 dẫn tới quầy. Hết lỗi 400 cụt (trước đây khách bấm đăng ký mới nhận lỗi). Miễn phí không bao giờ bị khoá.
- Tài liệu "bật cổng / thêm cổng mới chạm vào đâu": `63-cho-cam-cong-thanh-toan.md`.

**Kiểm**: 6 test Vitest mới (khoá/không khoá, buổi miễn phí, `fetchStatus`), test bảo mật mới cho `/competition/status` theo cấu hình VNPay, test cũ cập nhật mã `PAYMENT_UNAVAILABLE`.
**Đi thật Chrome** (ngăn xếp D3: service thi đấu thật + backend :5010 **không có** biến VNPay + Vite :5175):
- `/competition/status` → `paymentsEnabled:false`; `/public/branches` → `vnpayEnabled:false`.
- Buổi giao lưu 30.000đ: nút khoá, dòng giải thích (laptop; 375 px không tràn ngang).
- Giải đơn 50.000đ: rút khỏi giải rồi mở hộp đăng ký → hiện "Lệ phí 50.000đ", dòng 🔒, nút khoá; không gửi được gì.
- Checkout: VNPay và chuyển khoản `disabled`, "CHƯA KHẢ DỤNG"; đặt đơn tiền mặt → `/orders/15` "Đặt hàng thành công… chờ nhận hàng".
- `/thanh-toan/vnpay?...` khi cổng tắt vẫn dựng, hiện "Chưa kiểm tra được kết quả" kèm liên kết đơn.

## M1 — CSP trên bản build production
Build có `VITE_SENTRY_DSN=https://…@localhost:9443/1`, chạy sau backend với `FRONTEND_DIST_DIR` (đúng như bản Render), ingest giả HTTPS tự ký ở :9443:
- Có `CSP_CONNECT_EXTRA=https://localhost:9443` → lỗi trình duyệt được gửi đi (yêu cầu rời trang, chỉ hỏng ở chứng chỉ tự ký — kỳ vọng).
- Không đặt → trình duyệt **chặn**: "violates … connect-src 'self'" (đã bắt được sự kiện `securitypolicyviolation`).
- Quét `/dat-san`, `/shop`, `/thi-dau`, `/login` trên bản build: không có vi phạm CSP nào mới (Google Fonts, ảnh… đều qua). Chuyển trang ra cổng bằng `location.assign` không phụ thuộc `form-action` nên không bị chặn.
- **Không sửa `docker/nginx.conf`**: đã ghi sẵn trong hướng dẫn rằng đường B phải thêm origin thủ công (nginx không đọc `CSP_CONNECT_EXTRA`).

## M2 — Hai instance backend có an toàn không
Chạy thật hai tiến trình cùng lúc trên một DB (`bd_b2_test`), bắt đầu cùng một mili-giây, 30 lịch chờ duyệt quá hạn + 20 lịch cần nhắc + 6 đơn online quá hạn (đặt thật qua API):

| | Kết quả |
|---|---|
| Lịch quá hạn | 30/30 bị huỷ, 30 dòng kiểm toán, 30 thông báo, tối đa **1** mỗi lịch (một instance làm hết, instance kia 0) |
| Nhắc lịch | 20/20 nhắc, tối đa **1** thông báo mỗi lịch; hai instance chia việc 14 + 6, không trùng |
| Đơn quá hạn | 6/6 huỷ; instance kia kiểm 6 và bỏ qua sau khi khoá; kho 12 → 18 (đúng bằng trước khi đặt), mỗi dòng đơn đúng 1 phiếu `sale_return` |

Kết luận: **không cần `GET_LOCK`** cho các tác vụ đã đo (khoá dòng + kiểm lại, hoặc giành bằng cập nhật có điều kiện). Cập nhật `DeploymentGuide.md` §9. Còn chưa đo: `competitionFeeSweep`, `purge*`, email nhắc thật. Rate limit, SSE và tệp sơ đồ sân vẫn là lý do chỉ chạy một instance.

Bắt được một lỗi của chính bài đo: MySQL `NOW()` trên máy này theo giờ địa phương trong khi backend ghi UTC → lần đầu đơn/lịch nhắc "không quá hạn". Đã đổi sang `UTC_TIMESTAMP()`; kết quả trên là của lần chạy đúng. (Lưu ý cho ai viết script SQL tay trên DB này.)

## M3 — Sao lưu cả hai DB + cảnh báo cron lỗi
- Sao lưu `bd_d3_walk` + `comp_d3_walk` cùng lúc (~1 s; 37 bảng/363 dòng và 23 bảng/1762 dòng), khôi phục vào hai DB mới (28 s và 22 s), **khớp 100% số dòng** theo manifest cả hai.
- Mọi `bd:customer:<id>` trong DB thi đấu đều có khách ở DB chính, cả bản gốc lẫn bản khôi phục (chỉ 2 khách gắn tài khoản trong dữ liệu thử — bằng chứng yếu về độ phủ).
- Cảnh báo khi cron hỏng: tài liệu "công tắc người chết" (`… && curl $BACKUP_HEALTHCHECK_URL`). Đã thử thật: sao lưu DB không tồn tại → mã thoát 1, **không** để lại tệp, nhánh `&&` không chạy. Cập nhật `DeploymentGuide.md` §7.
- DB khôi phục thử đã xoá.

## Kết quả bộ test
| Bộ | |
|---|---|
| Frontend Vitest | 655 pass (52 file) |
| Backend Jest | 1059 pass (72 suite) |
| Security (`bd_b2_test`) | 262 pass (13 suite) |
| ESLint | 0 lỗi (21 cảnh báo cũ) |
| `docs:build` | khớp 136 route |

Test cũ phải sửa: `competitionGateway.test.js` (status giờ có `paymentsEnabled`).

## Chưa kiểm / còn mở
- **Backend :5000 của bạn đã chạy code mới**, nhưng ngăn xếp M0 chạy ở :5010 — chưa thử hộp đăng ký có phí trên chính :5000 (DB demo chưa có giải thi đấu có phí).
- Hộp đăng ký **giải đôi** khi cổng tắt chưa đi tay (chỉ giải đơn); phần khoá dùng chung code, có test render cho khung buổi nhưng không có test render cho hộp thoại (nó tải hồ sơ bất đồng bộ nên SSR không dựng được).
- M1 đo trên Sentry giả HTTPS tự ký, **chưa** thấy sự kiện hiện trên giao diện Sentry thật (cần DSN); đường nginx (compose) chưa chạy (không dùng Docker ở đây).
- M2: chưa đo `competitionFeeSweep`, `purge*`; email nhắc không đo (chỉ thông báo trong ứng dụng).
- M3: chưa thử TLS/Aiven, chưa thử cron Linux thật.
- Văn bản mô tả lệ phí ("thanh toán online (VNPay) để giữ chỗ") ở phần thông tin giải/buổi vẫn nguyên khi cổng tắt — chỉ nút và ghi chú khoá thay đổi; có thể đổi lời nếu bạn muốn.
- Hoãn: M4 hoàn tiền qua cổng, MoMo, vòng trả tiền thật với khoá VNPay sandbox, Sentry thật.
- Dọn dẹp còn lại (chưa làm vì cần bạn nói): các server thử :5001 (bd_b2_test), :5002/:5003 (đã mất thư mục build, nên giờ trả 404), :5010/:5102/:5175, :5180/:5181, ingest giả :9443; file `frontend/vite.s62.config.js`, `vite.d3-walk.config.js`; `backend/.backups/`; DB `bd_d3_walk`/`comp_d3_walk`.

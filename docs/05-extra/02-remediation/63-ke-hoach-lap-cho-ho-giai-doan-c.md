# Kế hoạch 63 — Lấp các chỗ hở còn lại của giai đoạn C

Nhánh: `feat/ke-hoach-63-lap-cho-ho-giai-doan-c` (cắt từ `backup/main-truoc-giai-doan-a` @ `2a0b8e6`). Chỉ merge vào backup, không đụng `main`.
Trạng thái: **chờ duyệt (bản điều chỉnh)** — chưa viết dòng code nào.
Điều chỉnh theo chủ dự án: **chưa tích hợp cổng thanh toán** (VNPay/MoMo/hoàn tiền) ở đợt này, để sau; nhưng **giao diện và luồng xử lý phải đầy đủ** khi cổng tắt, và sẵn chỗ cắm cổng sau này.

Nguồn: mục "Chưa chắc / giới hạn" của `58-ket-qua-giai-doan-c.md` và tiêu chí xong của giai đoạn C trong `47-review-pm-du-an.md` §6 ("thanh toán sandbox chạy hết vòng; lỗi production hiện trên Sentry; có quy trình backup đã thử khôi phục").

## Hiện trạng
Giai đoạn C đã làm theo hướng portfolio (kế hoạch 57): VNPay cho đơn cửa hàng + lệ phí thi đấu (đã chạy với khoá giả, IPN tự ký), backup/restore có diễn tập trên MySQL 9.5, pino + Sentry (tắt mặc định), ghi chú một instance. **Ba tiêu chí xong chưa đạt trọn** vì cần thứ bên ngoài; còn lại là các chỗ "chưa kiểm" tôi có thể tự lấp.

## Các mục đề nghị làm

### M0 — Luồng thanh toán vẫn hiện đủ để xem, nhưng chưa trả được (mục mới, quan trọng nhất)
Nguyên tắc (theo chủ dự án): **mọi bước thanh toán vẫn có trên giao diện, người xem đi hết luồng được, nhưng nút trả tiền bị khoá kèm lời giải thích** ("Thanh toán online chưa khả dụng — sắp có"). Khi sau này bật cổng chỉ cần đặt biến môi trường, không đổi giao diện. Hiện nay khi cổng tắt, giao diện lại **giấu** hẳn VNPay và có chỗ ném lỗi cụt — đó là cái cần đổi.
- **Cửa hàng (Checkout)**: luôn hiện lựa chọn "VNPay" và "Chuyển khoản"; khi chưa bật thì ô bị mờ, có dòng "chưa khả dụng", không chọn được; mặc định vẫn là tiền mặt. Trang trả về `/thanh-toan/vnpay` vẫn dựng đủ các trạng thái (thành công / thất bại / đang xác nhận) để xem.
- **Giải / buổi có lệ phí**: hộp đăng ký vẫn hiện số tiền (phí × số người), bước "Thanh toán" với nút "Thanh toán VNPay" **bị khoá + giải thích**, kèm dòng "Hoặc đăng ký và thanh toán tại quầy" (nhân viên đăng ký hộ, thu tiền mặt như hiện nay). Không còn lỗi 400 cụt: backend trả mã/thông điệp rõ (`PAYMENT_UNAVAILABLE`) để giao diện hiển thị đúng. Thẻ "Chờ thanh toán" / "Cần hoàn tiền" và trang đối soát vẫn dựng đầy đủ.
- **Nhân viên**: đối soát lệ phí, hoá đơn, hoàn/huỷ (`voidInvoice`), báo cáo doanh thu giữ nguyên và đi thật.
- Đi thật toàn bộ luồng cổng tắt: đặt sân (trả tại quầy), thanh toán sân/POS tiền mặt, đơn online tiền mặt, đăng ký giải có phí qua nhân viên.
- **Chỗ cắm cổng sau này**: tài liệu ngắn "bật cổng cần chạm vào đâu" (`paymentConfig`, `PaymentService.processWebhook` là nơi duy nhất đổi trạng thái tiền, `OnlineOrderService`, `feeService`).
- Có test (Vitest cho các trạng thái khoá, test backend cho mã `PAYMENT_UNAVAILABLE`), đi thật Chrome laptop + 375 px.

### M1 — Kiểm CSP trên bản build production (nhỏ)
Ghi ở 58: Sentry frontend (và chuyển trang ra ngoài) **chưa quan sát dưới CSP thật** vì Vite dev không gắn CSP. Build frontend, chạy sau backend với `FRONTEND_DIST_DIR`, đi thật Chrome xem console có vi phạm CSP; thử `CSP_CONNECT_EXTRA` với ingest giả. Sửa `docker/nginx.conf` nếu cần. (Phần cổng thanh toán bỏ ra khỏi mục này.)

### M2 — Hai instance backend có an toàn không (vừa)
N3 mới chỉ là tài liệu. Chạy thật hai backend trên cùng DB cho sweep hết hạn, nhắc lịch, outbox chạy đồng thời; đếm nhắc trùng, lịch huỷ hai lần, outbox gửi đôi. Có trùng thì thêm `GET_LOCK` quanh từng tác vụ nền + test; không thì ghi bằng chứng.

### M3 — Diễn tập backup DB thi đấu + cảnh báo cron lỗi (vừa)
Mới diễn tập DB chính. Dùng `comp_d3_walk`: backup cả hai cùng lúc, restore vào hai DB mới, kiểm số dòng theo manifest và `bd:customer:<id>`. Cảnh báo cron lỗi: hướng dẫn `MAILTO`/healthcheck + test mã thoát (không dựng hạ tầng).

## Hoãn sang sau (theo chủ dự án)
Tích hợp cổng thanh toán thật: VNPay sandbox/production, IPN công khai, hoàn tiền qua cổng (M4 cũ), MoMo. Mã VNPay đã có vẫn **giữ nguyên, tắt mặc định** (không gỡ), không đụng tới trong đợt này.

## Cần bạn cung cấp
Chỉ còn tuỳ chọn: `SENTRY_DSN` (để thấy lỗi lên giao diện Sentry) và chuỗi Aiven (diễn tập TLS). Không cần khoá thanh toán.

## Thứ tự và tiêu chuẩn xong
1. M0 → đi thật cổng tắt, sửa hở, tài liệu chỗ cắm cổng.
2. M1 → build + đi thật Chrome (laptop + 375 px), ghi vi phạm CSP nếu có và sửa.
3. M2 → chạy hai instance, báo cáo số liệu; chỉ thêm khoá nếu đo thấy trùng.
4. M3 → diễn tập hai DB, test mã thoát, cập nhật `DeploymentGuide.md` mục 7.
5. Chạy lại toàn bộ bộ test (backend, security, frontend, eslint, `docs:build`); viết `63-ket-qua-...md`; trình bạn duyệt rồi mới merge vào backup.

## Cần bạn quyết
- Duyệt M0 (bản "hiện flow, khoá nút trả") + M1 + M2 + M3, hoãn tích hợp cổng?

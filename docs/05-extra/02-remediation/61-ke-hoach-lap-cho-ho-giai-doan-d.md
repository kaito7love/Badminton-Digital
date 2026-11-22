# Kế hoạch 61 — Lấp các chỗ hở còn lại của giai đoạn D

Nhánh: `feat/ke-hoach-61-lap-cho-ho-giai-doan-d` (cắt từ `backup/main-truoc-giai-doan-a` @ `91c3114`). Chỉ merge vào backup, không đụng `main`.
Trạng thái: đã duyệt (M1+M2+M3, hoãn M4) và đã làm — kết quả ở `60-ket-qua-giai-doan-d.md`.

Nguồn: mục "Còn hở" của báo cáo D (`60-ket-qua-giai-doan-d.md`). Đã đọc code để xác định đúng phạm vi từng mục.

## Phát hiện khi khảo sát (đính chính báo cáo D)

Báo cáo D ghi "hoá đơn lệ phí chưa vào báo cáo doanh thu". Đọc code thì **chỉ đúng một nửa**:

| Báo cáo | Hiện tại với lệ phí | Kết luận |
|---|---|---|
| Doanh thu theo kỳ (`getRevenueReport`), dashboard "hôm nay" | Cộng theo `payments.status = 'paid'` + `invoice.total_amount` → lệ phí đã trả **đã được tính**; khoản đã hoàn (`resolveRefunded` đặt payment `refunded`) **bị loại** | Đúng, không cần sửa |
| Doanh thu theo nguồn (`getRevenueBreakdown`, tab "Nguồn doanh thu") | Dòng hoá đơn lệ phí có `line_kind = 'other'` → rơi vào nhóm **"Khác"** | Lẫn với mọi thứ khác, không tách được |
| Xuất báo cáo (`getExportData`) | Dùng lại `getRevenueReport` + dashboard → đã tính lệ phí đã trả | Đúng, không cần sửa |

## Các mục

### M1 — Tách "Lệ phí thi đấu" thành một nguồn doanh thu riêng (nhỏ, nên làm)
- `REVENUE_SOURCE_CASE` thêm nhánh `competition_fee` dựa vào `invoice.is_competition_fee = 1` (hoá đơn lệ phí không có `reference_type`, nên phân loại theo cờ hoá đơn).
- `RevenueBreakdownTab`: thêm nhãn "Lệ phí thi đấu" vào `SOURCE_LABELS` / `SOURCE_ORDER`.
- Rà mọi chỗ khác đang cộng theo `line_kind` (file xuất đã kiểm: dùng báo cáo theo kỳ, không cần sửa).
- Khoản bị huỷ/hoàn: hoá đơn `void` không được tính vào breakdown (kiểm tra cả bảng này, vì breakdown đọc `invoice_lines` chứ không đọc `payments`).
- Test: Jest cho phân loại nguồn (có trường hợp hoá đơn void); test bảo mật/DB nếu có sẵn khung cho báo cáo.

### M2 — "Chờ thanh toán" ở `/my-tournaments` (nhỏ–vừa, nên làm)
- Hiện giữ chỗ chưa trả không xuất hiện ở trang này (service chưa có đăng ký, chỉ có `registration_holds`; app chính có `GET /competition-fees/mine`).
- Trang gọi thêm `feesApi.mine()`; mỗi khoản `pending` còn hạn hiện thẻ "Chờ thanh toán" có đếm ngược và nút "Thanh toán qua VNPay" / "Bỏ giữ chỗ" (tái dùng `HoldPayCard`); khoản `paid` / `paid_unconfirmed` hiện thông báo "đã nhận tiền, đang xác nhận chỗ / cần quầy hoàn tiền".
- Pure logic vào `lib/holdPay.js` (gom khoản theo giải/buổi, lọc khoản còn hiệu lực) + Vitest; render test trong `public-ui.test.jsx`. Lỗi tải khoản không làm hỏng trang (như `.catch` hiện tại của các nguồn khác).
- Đi thật trên Chrome (laptop + 375 px).

### M3 — Đi tay giải đôi có phí trên Chrome (chỉ kiểm thử, không đổi code nếu không có lỗi)
- Đăng ký đôi: mình + một đồng đội có tài khoản; rồi đồng đội chưa có tài khoản (guest). Số tiền = 2 × phí, hai chỗ giữ, IPN → cả hai vào giải. Chạy với ngăn xếp thử D3 đã có (`launch-d3.js`, cổng :5102/:5010/:5175).
- Ghi bằng chứng vào báo cáo; nếu thấy lỗi thì sửa trong nhánh này.

### M4 — Hoàn tiền qua cổng VNPay (lớn, **đề nghị hoãn**)
- Cần gọi API hoàn tiền của VNPay (`vnp_Command=refund`, cần `vnp_TransactionNo` của lần trả, chữ ký riêng) và lưu mã giao dịch; hiện `PaymentService.processVnpayIpn` có thể chưa lưu mã này (cần kiểm).
- Không thể chứng minh chạy thật nếu không có tài khoản sandbox của bạn (`VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET`); làm mà chỉ có test giả thì không đạt tiêu chuẩn "test thật" của dự án.
- Kèm quyết định chính sách chưa có: rút giải đã trả có tự hoàn không, hoàn bao nhiêu, trước hạn nào. Hiện giao diện cảnh báo "không hoàn tự động".
- Đề xuất: để M4 thành kế hoạch riêng sau khi bạn có khoá sandbox và chốt chính sách.

## Thứ tự và tiêu chuẩn xong
1. M1 → test Jest + test bảo mật + `docs:build` (không thêm route nên không đổi openapi).
2. M2 → Vitest + eslint + đi thật Chrome.
3. M3 → đi thật, báo cáo.
4. Chạy lại toàn bộ bộ test (service, backend, security, frontend, eslint); viết mục "Kế hoạch 61" vào `60-ket-qua-giai-doan-d.md`; trình bạn duyệt rồi mới merge vào backup.

## Cần bạn quyết
- Duyệt làm M1 + M2 + M3 (đề nghị), hoãn M4?
- Hay muốn làm cả M4 ngay (khi đó cần bạn cung cấp khoá sandbox và chốt chính sách hoàn tiền khi rút giải)?

# 56 — Kết quả hoàn thiện giai đoạn B (kế hoạch 55)

Nhánh `fix/hoan-thien-giai-doan-b` (từ backup `e98cf97`). Bằng chứng: `56-…` này và thư mục `55-anh/`. **M1–M3 xong; M4 (k6) chưa làm.**

## M1 — Danh sách thiết bị (commit `94e1a8a`)
- API `GET /auth/sessions`, `DELETE /auth/sessions/:id`, `POST /auth/sessions/revoke-others`; chỉ phiên của chính người gọi, id lạ → 404, IP che bớt, không lộ token, audit `auth.session_revoked`. Thẻ "Thiết bị đăng nhập" ở `/account`.
- Test: backend 984, `test:security` 218 (12 mới, gồm IDOR và id sai → 400), frontend 574.
- Chrome thật, 3 thiết bị cùng tài khoản: A đăng xuất B → B bị đá ra `/login`, C còn sống; A đăng xuất các thiết bị khác → C bị đá, A còn. Điện thoại 390 px không tràn ngang. Ảnh `m1-*.png`, log `m1-log.json`.

## M2 — Thay `confirm()`/`prompt()` (commit `5099320`)
- `utils/confirmDialog.js` + `ConfirmHost`; 13 chỗ ở 12 trang; ESLint cấm `alert`/`confirm`/`prompt`.
- Frontend 581, lint 0 lỗi, build OK.
- Chrome thật: xoá sân, xoá khách, đổi tên khu vực, khách huỷ lịch (laptop + điện thoại): Huỷ/Escape giữ nguyên dữ liệu, đồng ý mới thực hiện; Tab bị khoá trong hộp; 0 hộp thoại gốc. Ảnh `m2-*.png`, log `m2-log.json`.
- **Chưa bấm thử trên Chrome:** phụ kiện, nhà cung cấp, nhân viên, giỏ hàng, đơn hàng, POS, voucher, đổi chi nhánh, "Gộp hồ sơ" (cùng mẫu mã, đã qua build + lint).

## M3a — B1: toast trên các trang đã bỏ `alert()`
Script `m3-b1-toast-cac-trang.js` (Chrome thật; lỗi mạng giả bằng CDP: mọi yêu cầu ghi và `/export` trả 400 "LỖI THỬ"; cảnh báo kiểm tra dữ liệu không cần mạng).

| Trang (tệp) | Kích hoạt | Toast thấy được |
|---|---|---|
| Retail/PosTab | thêm sản phẩm vào giỏ, mạng lỗi | LỖI THỬ… |
| Retail/VoucherTab | gửi form trống | "Cần mã và giá trị giảm hợp lệ" |
| Retail/CatalogTab | tạo sản phẩm trống | "Cần tên sản phẩm và ít nhất 1 biến thể…" |
| Retail/RetailStockTab | tạo phiếu nhập trống | "Cần ít nhất 1 dòng sản phẩm hợp lệ" |
| Accessories/GoodsReceiptTab | tạo phiếu nhập trống | "Cần ít nhất 1 dòng sản phẩm hợp lệ" |
| Accessories/StockMovementsTab | gửi điều chỉnh kho | "Validation failed" (lỗi từ server; nhánh cảnh báo "Chọn sản phẩm…" chưa chạm) |
| Accessories/ProductsTab | xoá, mạng lỗi | LỖI THỬ… |
| Accessories/SuppliersTab | xoá, mạng lỗi | LỖI THỬ… |
| Courts/CourtsPage | xoá sân, mạng lỗi | LỖI THỬ… |
| Customers/CustomersPage | xoá khách, mạng lỗi | LỖI THỬ… |
| Employees/EmployeesPage | xoá nhân viên, mạng lỗi | LỖI THỬ… |
| Reports/OverviewTab | xuất Excel, mạng lỗi | LỖI THỬ… |

- **12/14 trang** hiện đúng toast; **0 hộp thoại `alert()` gốc** ở cả 12 (`m3-b1-log.json`, `hopThoaiGocTong: []`). Ảnh `m3-b1-*.png`.
- **Chưa kích hoạt được:** `Cart/CartPage` (cảnh báo nhân viên ở giỏ hàng) và `Orders/OrderDetailPage` (huỷ đơn không thành công). Cần một giỏ/đơn dựng sẵn; đã qua build + lint.
- Toast góc trên phải đè lên khối tài khoản ở thanh trên trong ~6–8 giây; không chặn thao tác.

## M3b — B3: email nhắc lịch qua SMTP thật
Script `m3-b3-email-ethereal.js`: tài khoản **Ethereal** tạm (`smtp.ethereal.email:587`; thư không tới người thật), lịch confirmed của khách demo bắt đầu sau ~60 phút, chạy đúng `NotificationService.sendDueReminders`.
- Quét lần 1: nhắc **1** lịch. SMTP phản hồi `250 Accepted`, người nhận `customer@badminton.com`, tiêu đề "Sắp tới giờ chơi — Badminton Digital", nội dung đúng tên sân + ngày + giờ. Thông báo trong app cùng lúc: loại `booking.reminder`.
- Quét lần 2: nhắc **0**; tổng email = 1 → **không nhắc đôi**. Lịch thử đã dọn.
- Chi tiết và đường dẫn xem thư trong `m3-b3-log.json`.
- **Chưa kiểm:** thư hiển thị ở hộp thư Gmail/Outlook thật (Ethereal chỉ chứng minh SMTP nhận và nội dung đúng).

## M4 — Đo k6 cho B2
Chưa làm.

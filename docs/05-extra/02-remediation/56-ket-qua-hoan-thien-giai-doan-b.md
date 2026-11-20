# 56 — Kết quả hoàn thiện giai đoạn B (kế hoạch 55)

Nhánh `fix/hoan-thien-giai-doan-b` (từ backup `e98cf97`). Bằng chứng: `56-…` này và thư mục `55-anh/`. **M1–M4 xong.**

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
Câu hỏi: truy vấn đếm phiên thêm vào mỗi request đã đăng nhập (`authMiddleware`/`sseAuthMiddleware`) có làm chậm API không?

**Cách đo** (`m4-k6-b2.sh`, `m4-k6-b2-dao-thu-tu.sh`, kết quả trong `55-anh/m4-ket-qua/`): `k6/load_test.js` (100 VU + 40 VU của kế hoạch 46, chỉ đọc, ~5 phút/lượt), cùng máy, cùng DB `bd_k6_46` (5.109 booking), hai backend `NODE_ENV=production`:
- **TRƯỚC** = `7155758` (backup trước giai đoạn B) ở `:5073`; **SAU** = `d9bafeb` (nhánh B2, chỉ thêm B2) ở `:5072`. Đã kiểm bằng claim `sid` trong refresh token (trước: không; sau: có).
- 7 lượt xen kẽ: lượt 1 của mỗi bên là làm ấm, **bỏ**; lượt 2, 3 theo thứ tự trước→sau; lượt 4 **đảo** thứ tự (sau→trước) để loại nhiễu do thứ tự. Mọi lượt: `http_req_failed` 0, mọi ngưỡng của script đạt. Máy dùng chung với ứng dụng nền (CPU nền 6–9%, một lần 25% ở lượt làm ấm).

**Kết quả** (trung bình 3 lượt đo mỗi bên):

| Luồng | median trước → sau | p95 trước → sau |
|---|---|---|
| tổng | 11,3 → 14,7 ms (+30%) | 60 → 101 ms (+68%) |
| `public_browse` (không đăng nhập — **không chạm code B2**) | 9,2 → 11,3 ms (+23%) | 58 → 89 ms (+52%) |
| `staff_courts` | 11,1 → 15,6 ms (+41%) | 52 → 102 ms (+97%) |
| `booking_ops` | 19,2 → 23,8 ms (+24%) | 67 → 120 ms (+79%) |
| `reports` | 15,7 → 21,9 ms (+39%) | 81 → 150 ms (+87%) |
| `booking_page` (công khai + 1 lần đăng nhập) | 10,7 → 12,8 ms (+20%) | 68 → 101 ms (+48%) |
| `customer_notify` (`GET /notifications`, mỗi request qua auth) | 8,9 → 13,2 ms (+48%) | 42 → 89 ms (+114%) |

p95 tổng từng lượt (trước / sau): lượt 2: 61 / 132; lượt 3: 65 / 88; lượt 4 (đảo): 55 / 84.

**Đọc kết quả**
- Bên SAU chậm hơn **ở cả 4 lượt, kể cả lượt đảo thứ tự** → không phải do thứ tự chạy.
- Nhưng luồng **công khai cũng chậm +23% (median)** dù B2 không chạm vào nó (diff chỉ gồm auth, `jwt`, model, `server.js` thêm một job dọn phiên). Tức hai tiến trình lệch nhau khoảng +20–25% vì lý do không thuộc B2 (nhiễu tiến trình/máy). Phần **dư** của các luồng có đăng nhập so với luồng công khai là ước lượng gần nhất cho chi phí B2: median **cộng thêm ~+2–4 ms/request** (`staff_courts` +4,5 vs +2,1 của công khai; `customer_notify` +4,3).
- Giá trị tuyệt đối vẫn nhỏ: median ≤ 24 ms, p95 ≤ 150 ms ở 140 VU, không lỗi. Mức p95 cao nhất của lượt SAU (132 ms) có lượt nhiễu; hai lượt còn lại 88 và 84 ms.
- **Giới hạn:** chỉ 3 lượt mỗi bên, cùng một máy có tải nền; chưa tách riêng chi phí của câu lệnh đếm bằng profiler; một token khách cho mọi VU `customer_notify`.

**Kết luận:** B2 làm mỗi request đã đăng nhập chậm thêm chừng vài mili-giây (đo được, không đáng kể ở quy mô này), không gây lỗi. Tôi **không sửa gì**. Nếu muốn giảm: cache sự tồn tại của phiên trong bộ nhớ vài giây (5–10 s) — đổi lại đăng xuất một thiết bị chỉ có hiệu lực tới 5–10 s thay vì ngay lập tức, nên cần bạn quyết định. Khuyến nghị: **chưa cần**.

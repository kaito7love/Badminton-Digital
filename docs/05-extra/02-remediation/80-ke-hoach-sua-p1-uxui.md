# 80 — Kế hoạch sửa nhóm P1 của báo cáo UX/UI 78

Ngày: 2026-12-15 · Nhánh: `ke-hoach-80-sua-p1-uxui`, tách từ `ke-hoach-79-sua-p0-uxui` @ `dcdb37a`. Kế hoạch này dùng lại
bộ nhãn `utils/displayLabels.js` và hộp thoại `Modal` mới của kế hoạch 79, nên **nhánh 79 phải được gộp trước**.
Gộp vào `backup/main-truoc-giai-doan-a`, **không đụng `main`**. Chưa sửa mã: chờ duyệt.

Nguồn:
- [78-danh-gia-uxui-toan-du-an.md](78-danh-gia-uxui-toan-du-an.md) §2 (P1).
- Bảng chấm lại sau kế hoạch 79: 5,5/10. Năm việc kéo điểm nhiều nhất là các đợt 1–5 bên dưới.

## Phạm vi

Kế hoạch có **5 đợt**. Mỗi đợt đều:
- có test;
- được thử thật bằng cú bấm trên laptop 1366×768 và điện thoại 390×844, ở môi trường riêng với DB thử;
- có báo cáo kết quả, rồi chờ duyệt mới gộp.

Nguyên tắc giữ như kế hoạch 79: **chỉ sửa giao diện, không đổi logic backend hay API**. Chỗ nào chỉ sửa được bằng cách đổi API thì ghi
"cần cho phép" và để ngoài phạm vi.

| Đợt | Việc (số theo bảng chấm lại) | Đụng tới | Cỡ |
|---|---|---|---|
| 1 | 2 — menu quản trị, icon SVG, "Bỏ qua tới nội dung", đầu trang gọn | khung quản trị | vừa |
| 2 | 3 — trang 404, tiêu đề tab, favicon, lỗi đúng nguyên nhân và nút thử lại | toàn app, phần khung | nhỏ |
| 3 | 4 — bán lẻ có tìm kiếm và tồn kho; thẻ sân gọn, nút sửa/xoá rõ ràng | 2 trang nhân viên | vừa |
| 4 | 5 — biểu đồ cột, số có kỳ, nhãn tỷ lệ lấp đầy đúng nghĩa | dashboard, báo cáo | nhỏ |
| 5 | 1 — một hệ thiết kế, bỏ emoji ở các nút còn lại, tiền/ngày/chính tả thống nhất | toàn app | lớn |

Thứ tự đề xuất là 2 → 1 → 3 → 4 → 5. Đợt 2 nhỏ nhất và ai cũng thấy. Đợt 5 dùng lại bộ icon làm ở đợt 1 nên phải đi sau đợt 1.

**Ngoài phạm vi**:
- trợ lý ảo;
- tìm lịch đặt theo SĐT trên mọi ngày, vì cần thêm tham số `search` cho `GET /bookings`, tức là cần cho phép;
- tỷ lệ lấp đầy tính cả sân đang dùng cho thi đấu, vì cần đổi backend (xem câu hỏi 3);
- các mục P2 khác của báo cáo 78: ảnh sản phẩm thật, khách tự sửa thông tin, thanh mua cố định ở trang chi tiết sản phẩm.

---

## Đợt 1 — Khung quản trị và điều hướng

Tệp chính: `layouts/SidebarLayout.jsx`, `layouts/icons.jsx`.

### 1a. Bộ icon SVG (nền cho đợt 1 và đợt 5)
- Thay 16 icon emoji trong `layouts/icons.jsx` bằng SVG nét. Các icon nằm trong repo, mỗi icon là một component `({ className })`, dùng
  `currentColor` và có `aria-hidden="true"`.
- Bộ icon nằm ở `components/icons/` và thêm các icon cần cho đợt 3 và 5: sửa, xoá, thêm, tìm, in, bắt đầu, kết thúc, cảnh báo, làm mới,
  thu gọn, đóng.
- Mỗi mục menu có **icon riêng**:
  - "Thi đấu" là cúp, còn "Giải đấu" là nhánh đấu.
  - "Khách hàng" là người, còn "Người chơi" là vợt.
  - "Đặt sân" là lịch, còn "Lệ phí online" là thẻ tiền.
  - Ba mục 📋 tách thành Thông báo (chuông), Nhật ký hoạt động (danh sách), Nhật ký hệ thống (khiên) và Chờ duyệt (dấu tích).
- **Test**: mỗi mục trong `NAV_GROUPS` có icon khác nhau; không còn ký tự emoji trong `icons.jsx`, kiểm bằng regex Unicode
  `\p{Extended_Pictographic}`.

### 1b. Menu gọn, thấy đủ trên laptop
- Mỗi mục cao **44 px** (đang 72 px). Ô icon 28 px thay cho 36 px, chữ 14 px giữ nguyên.
- Nhóm menu **thu gọn được**:
  - Bấm tiêu đề nhóm để mở/đóng. Trạng thái lưu ở `localStorage`, cùng kiểu `COLLAPSE_KEY` đang có.
  - Nhóm chứa trang đang mở luôn mở.
  - Tiêu đề nhóm là `<button aria-expanded>`.
- Mục tiêu đo được: ở 1366×768 với tài khoản admin, **thấy hết 19 mục mà không cuộn menu**, khi tất cả các nhóm đều mở. Nếu đo không đạt
  thì mặc định đóng nhóm "Thi đấu" và nhóm "Quản lý".
- Nhãn nhóm ("TỔNG QUAN", "VẬN HÀNH") ở giao diện sáng nâng lên 12 px, đạt tương phản ≥ 4,5. Hiện là 10 px, tương phản 2,54.
- Viết hoa chữ đầu theo tiếng Việt: "Quản lý sân", "Đặt sân", "Dịch vụ & kho" (đang "Quản Lý Sân"…).
- Nút thu gọn menu "◀" đổi sang icon có `aria-label="Thu gọn menu"` / `"Mở rộng menu"`.

### 1c. Thanh dưới trên điện thoại
- Thay cách lấy 5 mục đầu danh sách bằng **danh sách chọn sẵn theo vai**:
  - admin và quản lý: Tổng quan · Sân · Đặt sân · Bán lẻ · Thêm.
  - nhân viên: Sân · Đặt sân · Bán lẻ · Khách hàng · Thêm.
- "Sơ đồ mặt bằng" (việc làm một lần) chuyển vào "Thêm".
- Mỗi mục trên thanh dưới cao ≥ 44 px.
- **Test**: hàm thuần chọn mục thanh dưới theo vai, có test cho cả 3 vai.

### 1d. Tiếp cận và đầu trang
- **"Bỏ qua tới nội dung"**: liên kết đầu tiên trong `SidebarLayout`, `SiteHeader` (khách) và `PublicShell`. Liên kết này chỉ hiện khi được
  focus và nhảy tới `<main id="noi-dung" tabIndex={-1}>`.
- Chỉ còn **một `<h1>`** mỗi trang: logo "Digital Admin" đổi thành `<p>`/`<span>`.
- Đầu mỗi trang quản trị gọn lại:
  - Bỏ dòng chữ nhỏ tiếng Anh ở 8 trang ("Live System Dashboard", "Realtime Court Matrix", "Accessories", "Customers", "Employees", "Retail",
    "Settings", "Email").
  - Bỏ thẻ trang trí "⚡ Badminton Digital Core" trên dashboard.
  - Mục tiêu: phần đầu trang ≤ 120 px (đang ~240 px).
- "🌐 Xem Trang Chủ Landing" → "Xem trang của khách".
- Nhân viên mở trang nào cũng có một lời gọi `GET /api/v1/branches` trả 403. `BranchContext` đã chặn lời gọi này với vai không phải admin,
  nên cần tìm nơi khác đang gọi và chỉ gọi khi là admin. Không đổi quyền ở backend.

---

## Đợt 2 — Lỗi, 404, tiêu đề tab, favicon

### 2a. Trang 404
- `<Route path="*">` hiện đang lặng lẽ quay về trang chủ. Thay bằng `pages/NotFound/NotFoundPage.jsx`:
  - Trang nằm trong `CustomerLayout`, có header và footer chung.
  - Nội dung: "Không tìm thấy trang", đường dẫn vừa gõ, và hai nút "Về trang chủ" · "Đặt sân".
- Đường dẫn sai bên trong khu quản trị (`/courts/abc`, `/khong-co`) hiện 404 **trong** khung sidebar, để không mất menu.
- **Test**: render 404; route khớp đúng trang 404 với đường dẫn lạ.

### 2b. Tiêu đề tab theo trang
- Thêm module thuần `routes/pageTitles.js`: bảng đường dẫn → tiêu đề, ví dụ "Đặt sân · Badminton Digital", "Quản lý sân · Badminton Digital".
- Một component `DocumentTitle` đặt trong `AppRoutes` đặt `document.title` mỗi lần đổi trang.
- Trang có tên riêng (chi tiết sản phẩm, giải đấu) tự đặt tiêu đề cụ thể hơn qua hook `usePageTitle(title)` sau khi tải xong.
- **Test**: mọi `path` trong `AppRoutes` và các route thi đấu đều có tiêu đề. Test đọc danh sách route, nên thêm trang mà quên tiêu đề thì
  test đỏ.

### 2c. Favicon và mô tả
- `public/favicon.svg` vẽ từ `BrandMark` (vợt trên ô xanh), thêm `<link rel="icon">` vào `index.html`. Favicon cùng nguồn gốc nên không
  phải sửa CSP.
- Thêm `<meta name="description">` bằng tiếng Việt, đúng sự thật, không dùng chữ "Premium".

### 2d. Lỗi đúng nguyên nhân và có nút thử lại
- **Thi đấu**:
  - Hiện tại `CompetitionContext` coi "không gọi được `/competition/status`" là "chưa bật", nên báo "Tính năng thi đấu chưa được bật" và ẩn
    menu.
  - Sửa: thêm trạng thái `unreachable` khi lần hỏi đầu tiên lỗi mạng hoặc 5xx. Lúc đó `FeatureGate` và `PublicShell` báo
    "Không kết nối được máy chủ" kèm nút "Thử lại" (gọi `refresh`). Menu "Thi đấu" vẫn hiện.
  - Khi server trả rõ là tắt thì giữ thông báo cũ.
- **`/dat-san`**: ô chi nhánh không còn kẹt "Đang tải…" khi lỗi. Ô hiện "Không tải được chi nhánh" kèm nút "Thử lại".
- **Cửa hàng**: thêm nút "Thử lại" ở khung lỗi.
- **Đăng nhập, đăng ký, quên mật khẩu**: khung lỗi có `role="alert"`, để trình đọc màn hình đọc lên.
- **Cảnh báo React Router**: bật cờ `v7_relativeSplatPath` sau khi kiểm các `<Link>` tương đối trong route có `*`, để hết cảnh báo trên
  console.
- **Test**:
  - Logic `unreachable` tách thành hàm thuần, có test.
  - Render `FeatureGate` ở 3 trạng thái.
  - Lỗi đăng nhập có `role="alert"`.
  - Thử thật: tắt backend, mở `/thi-dau`, `/dat-san`, `/shop`; bật lại, bấm "Thử lại" thì trang về bình thường.

---

## Đợt 3 — Bán lẻ và quản lý sân

### 3a. Bán lẻ tại quầy (`pages/Retail/PosTab.jsx`)
- **Ô tìm sản phẩm** trên lưới:
  - Lọc phía trình duyệt theo tên, tên biến thể, SKU; không phân biệt dấu.
  - Đi cùng bộ lọc danh mục đang có.
  - Có nút xoá ô tìm. Phím `/` đưa con trỏ vào ô tìm.
- **Tồn kho trên thẻ**:
  - Đọc `GET /inventory/product-stock-levels`, API đã có và nhân viên được đọc. Đọc theo trang, mỗi lần 100, ghép theo biến thể.
  - Mỗi nút biến thể ghi "Còn N". Dưới ngưỡng thấp thì tô vàng. Hết hàng thì nút mờ, ghi "Hết hàng" và không bấm được.
  - Backend vẫn chặn khi thêm (`assertProductStockAvailable`), nên đây chỉ là báo sớm, không đổi luật.
  - Sau mỗi lần thanh toán thì tải lại tồn kho.
- **Giá**: "+ 35.000đ" → "35.000đ" kèm chữ "Thêm", để không đọc nhầm thành phụ thu. Dùng `formatMoney` chung, bỏ hàm định dạng riêng của
  trang.
- **Test**: hàm thuần `filterProducts(products, query, categoryId)` và `stockBadge(stock, threshold)`.

### 3b. Quản lý sân (`pages/Courts/CourtsPage.jsx`)
- **Nút sửa và xoá sân**: bỏ hai emoji 16 px đứng sát nhau.
  - Thay bằng một nút "⋯" 44 px (icon SVG, `aria-label="Tuỳ chọn sân Sân 1"`) mở menu nhỏ "Sửa sân" / "Xoá sân".
  - "Xoá sân" màu đỏ, nằm cách "Sửa sân" một đường kẻ, và vẫn qua `confirmDialog` như hiện nay.
- **Thẻ gọn hơn để thấy nhiều sân**:
  - Laptop 4 thẻ một hàng (đang 3), điện thoại 2 thẻ một hàng cho sân trống. Sân đang chơi vẫn rộng cả hàng vì có đồng hồ và tạm tính.
  - Mục tiêu: chi nhánh 8 sân thấy hết ở 1366×768 mà không cuộn quá một màn.
  - Nếu 2 thẻ một hàng làm nút "Mở sân" nhỏ hơn 44 px thì giữ 1 thẻ một hàng và chỉ làm thẻ thấp lại.
- **Thêm nước/cầu nhiều loại một lần**:
  - Hộp "Thêm dịch vụ" cho chọn số lượng nhiều loại cùng lúc, bằng `QuantityStepper` có sẵn.
  - Bấm "Thêm" gọi `sessionService.addExtra` lần lượt cho từng loại; API không đổi.
  - Nếu giữa chừng có loại lỗi thì báo rõ loại nào đã thêm, loại nào chưa.
- **Test**: hàm thuần gom danh sách thêm; render menu tuỳ chọn có `aria-label` đúng.

---

## Đợt 4 — Dashboard và báo cáo

- **Biểu đồ doanh thu theo ngày dạng cột**:
  - Áp dụng cho `DashboardPage` (`LineChart type="monotone"`) và `Reports/OverviewTab` (`AreaChart type="monotone"`).
  - Đổi sang `BarChart` của recharts, đã có trong dependency.
  - Ngày không có doanh thu vẫn có cột 0. Trục Y viết gọn kiểu "1,2 tr". Tooltip ghi "T3 15/12 · 1.250.000đ".
- **Số nào cũng ghi kỳ**:
  - "Doanh thu hôm nay (15/12)".
  - "Doanh thu 7 ngày gần nhất (09/12–15/12)".
  - Báo cáo: "Tổng doanh thu · 01/12–15/12/2026", lấy theo bộ lọc kỳ đang chọn.
- **Tỷ lệ lấp đầy** hiện chỉ đếm phiên tính giờ (`court_sessions`), không đếm sân đang dùng cho thi đấu. Không đổi backend, chỉ đổi nhãn
  cho đúng nghĩa: "Sân đang tính giờ: 2/8 (25%)", kèm dòng nhỏ "Chưa gồm sân dùng cho giải/giao lưu".
- Tiền và ngày trên hai trang này dùng `formatMoney` và `formatBookingDate` chung, không còn `0 đ` hay `2026-12-15`.
- **Test**: hàm thuần tạo dữ liệu biểu đồ, có đủ ngày kể cả ngày 0 đồng, và nhãn kỳ.

---

## Đợt 5 — Một hệ thiết kế, bỏ emoji còn lại, thống nhất chữ

Đợt lớn nhất. **Cần chủ dự án chọn hướng** (câu hỏi 1) trước khi bắt đầu. Hướng đề xuất:

- **Khách hàng, đăng nhập/đăng ký, thi đấu công khai dùng Kinetic**:
  - Trang đăng nhập/đăng ký/quên mật khẩu vào `CustomerLayout`, có header và footer chung, cùng font và cùng kiểu nút chính với `/dat-san`.
  - Khu `/thi-dau` dùng cùng lề với header (`max-w-7xl` + cùng padding; hiện lề 123 px so với 67 px), cùng font tiêu đề, cùng nút chính.
    Không đổi bố cục hay logic thi đấu.
- **Quản trị giữ giao diện riêng nhưng có một bộ thành phần chung**:
  - `PageHeader`, `Button` (chính / phụ / nguy hiểm), `Card`, `Badge` đặt trong `components/UIComponents.jsx`.
  - Áp dụng cho mọi trang quản trị, để nút chính cùng màu, cùng cỡ ở mọi nơi.
  - Lưới Kinetic mà kế hoạch 79 đưa vào trang "Đặt sân" của nhân viên giữ nguyên, vì nó là thành phần dùng chung với khách.
- **Bỏ emoji ở mọi nút và nhãn có ý nghĩa**:
  - Gồm sửa, xoá, bắt đầu, kết thúc, in, làm mới, giỏ hàng, giao diện sáng/tối và các icon trạng thái. Thay bằng bộ SVG của đợt 1.
  - Emoji trang trí trong câu chữ thì bỏ hẳn.
  - **Test**: quét `src/**/*.jsx` (trừ dữ liệu demo và test), không còn emoji trong `<button>` hay `aria-label`. Cho phép một danh sách
    ngoại lệ có ghi lý do.
- **Chữ thống nhất**:
  - Tiền chỉ còn một kiểu `60.000đ`, bỏ `0 đ`, `đ0`, `60k`. Ngày chỉ còn `T3 15/12/2026`, hoặc `15/12` trong bảng hẹp.
  - Chính tả theo một kiểu: "Huỷ", "Hoá đơn", "Xoá". Có test quét chuỗi.
  - Còn ở trang nào thì sửa luôn ở trang đó.
- **Chữ viết tắt tên**: header và trang tài khoản dùng chung một hàm `initials(fullName)`. Hiện header ra "NK", trang tài khoản ra "VK" cho
  cùng một người. Có test.

Đợt này có thể chia nhỏ thành 5a (khách/đăng nhập/thi đấu), 5b (quản trị) và 5c (emoji và chữ) để dễ duyệt từng phần.

---

## Cách thử (mọi đợt)

- Môi trường riêng như kế hoạch 79: backend :5078, thi đấu :5178, web :5278, DB `bd_ux78_test`. Không dùng DB dev của chủ dự án.
- Bấm thật bằng Chrome không giao diện ở 1366×768 và 390×844, cả giao diện sáng lẫn tối, với các vai khách, nhân viên, quản lý và admin.
- Chạy lại bộ đo tự động của báo cáo 78 trước và sau mỗi đợt:
  - chữ dưới 12 px;
  - vùng chạm dưới 44 px;
  - tương phản;
  - tràn ngang;
  - chữ tiếng Anh;
  - lỗi console.
- `npm test`, `npm run build` và ESLint phải sạch trước khi báo cáo.
- Báo cáo kết quả: `80-ket-qua-sua-p1-uxui.md` kèm ảnh trước/sau trong `80-anh/`.

## Mục tiêu điểm

Sau 5 đợt, ước tính điểm tổng **6,5–7/10** (đang 5,5). Các khu thay đổi nhiều nhất:

| Khu | Hiện tại | Mục tiêu |
|---|---|---|
| Khung quản trị | 4 | 7 |
| Nhất quán thiết kế | 4 | 6,5 |
| Trạng thái lỗi | 5 | 7 |
| Dashboard | 5 | 6,5 |
| Khả năng tiếp cận | 5 | 6,5 |

## Câu hỏi cho chủ dự án

1. **Hướng hệ thiết kế (đợt 5)**:
   - (a) *Đề xuất*: Kinetic cho khách, đăng nhập và thi đấu công khai; quản trị giữ giao diện riêng nhưng dùng bộ thành phần chung.
   - (b) Đưa cả quản trị sang Kinetic. Cách này lâu hơn nhiều, và chữ hẹp viết hoa khó đọc trong bảng số liệu.
2. **Icon**:
   - (a) *Đề xuất*: tự vẽ khoảng 30 icon SVG trong repo, không thêm thư viện.
   - (b) Thêm thư viện icon như `lucide-react`. Cách này nhanh hơn nhưng thêm một dependency.
3. **Tỷ lệ lấp đầy**:
   - (a) *Đề xuất*: chỉ đổi nhãn cho đúng nghĩa, không đụng backend.
   - (b) Cho phép sửa `ReportService` để đếm cả sân đang dùng cho thi đấu. Đây là đổi logic backend.
4. **Thứ tự**: làm theo 2 → 1 → 3 → 4 → 5 như đề xuất, hay theo thứ tự khác?

Không có câu trả lời thì mình **không** coi là đồng ý: chưa sửa mã cho tới khi kế hoạch được duyệt.

## Quyết định (2026-12-15)

Chủ dự án duyệt kế hoạch và chọn **(a) cho cả 4 câu**:
1. Kinetic cho khách, đăng nhập và thi đấu công khai; quản trị giữ giao diện riêng, dùng bộ thành phần chung.
2. Tự vẽ icon SVG trong repo, không thêm thư viện.
3. Tỷ lệ lấp đầy chỉ đổi nhãn, không sửa backend.
4. Thứ tự 2 → 1 → 3 → 4 → 5.

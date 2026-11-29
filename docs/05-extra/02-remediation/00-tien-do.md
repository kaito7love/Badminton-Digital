# Tiến độ sửa lỗi — đã làm gì, còn gì chưa làm

**Cập nhật:** 2026-11-30 (mục 34 — giai đoạn A, B, C, D và kế hoạch 44, 46, 55–72 **đã lên `main` (`fe9761a`), đã push và đang chạy trên bản live**; mục 32, 33 cũng đã lên `main` cùng lần này; kế hoạch 74 làm việc đưa lên). Trước đó 2026-10-15 (mục 31 — đợt kiểm thử bảo mật và xử lý toàn bộ phát hiện, đã merge vào nhánh `test/ke-hoach-kiem-thu-bao-mat`, **chưa vào `main`**, chưa push); trước đó 2026-10-15 (mục 29 — chuyển mọi việc đặt sân sang `/dat-san` — và mục 30 — footer chung cho khu khách — cùng đã merge vào `main` cục bộ ở `0ccc767`, chưa push); trước đó 2026-10-14 (mục 28 — trang Đặt sân `/dat-san` làm lại, đã merge vào `main` cục bộ, chưa push); trước đó 2026-10-10 (mục 27 — header chung cho Trang chủ, Cửa hàng, Thi đấu, đã lên `main` và bản live); trước đó 2026-10-05 (bản demo công khai đã lên Render; mục 22 — sửa số proxy của Render trong `render.yaml` + dòng admin không mật khẩu trên trang đăng nhập demo — đã merge vào `main` và push). Trước đó 2026-10-03 (mục 19 — bấm điểm trực tiếp, tỉ số lên màn hình TV — và mục 20 — giải đấu tổ chức + vận hành được ngày thi đấu — đã merge vào `main` sau khi chủ dự án bấm thử: main fast-forward tới `030513f`, gồm cả hai nhánh). Trước đó 2026-09-28 (mục 18 — competition-service bước 1–3 kèm phần sửa sau khi bấm thử — đã merge vào `main`). Trước đó 2026-09-25 (mục 16 — nhóm sửa 4, hạ tầng deploy + bản demo công khai — và mục 17 — nhóm sửa 5, thao tác tại quầy — đã merge vào `main` sau khi gộp và test chung trên nhánh `test/merge-fix-groups-4-5`). Tài liệu này là nguồn sự thật duy nhất về tiến độ —
nếu khác với những gì `01-audit/*.md` mô tả, tin tài liệu này (audit là ảnh
chụp lúc phát hiện, không được cập nhật lại).

Quy trình áp dụng cho mọi nhánh dưới đây (đã thống nhất và giữ nguyên suốt):
tạo nhánh riêng từ `main` → viết plan → chờ duyệt ("code đi") → code + test
thật (chạy server thật, gọi API thật, truy vấn DB thật — không chỉ đọc code)
→ báo cáo kết quả → chờ duyệt merge ("merge vào main đi") → merge cục bộ vào
`main`. **Không có nhánh nào tự merge khi chưa được duyệt.**

`main` đã được push lên `origin` tới hết mục 34 (30/11/2026, `fe9761a`) — các ghi chú "chưa
push" ở những mục cũ hơn trong file này đúng tại thời điểm viết, chủ dự án đã
quyết định push sau đó. Push là quyết định của chủ dự án ở mỗi lần merge.

---

## Đã xong và đã merge vào `main`

### 1. `fix/security-critical` (merge tại `36545f8`)
Nguồn: các phát hiện 🔴 trong `../01-audit/SecurityAudit.md`. **Cố ý bỏ qua
mọi thứ liên quan thanh toán online** (webhook secret...) — module thanh
toán online sẽ tách riêng sau, chưa tích hợp.

- Bỏ JWT secret hardcode mặc định (`backend/src/utils/jwt.js`) — giờ bắt
  buộc phải có `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` ≥ 32 ký tự trong
  `.env`, thiếu là server không khởi động được.
- Thêm rate limit (`express-rate-limit`) cho `/login`, `/forgot-password`,
  `/reset-password` (10 lần/15 phút), `/register` (5 lần/giờ),
  `/refresh-token` (30 lần/15 phút).
- Chặn formula injection khi xuất Excel/CSV báo cáo (`reportExporter.js`) —
  giá trị ô bắt đầu bằng `= + - @` được thêm `'` phía trước.

### 2. `fix/data-integrity` (merge tại `294c228`)
Nguồn: các phát hiện trong `../01-audit/StabilityAudit.md` về race condition
và thiếu transaction.

- `CustomerService.updateCustomer` — bọc transaction + khoá dòng
  (`LOCK.UPDATE`), theo đúng mẫu đã dùng ở `BookingService.createBooking`.
- `BookingService.cancelBooking`/`confirmBooking` — tái cấu trúc để mở
  transaction và khoá dòng **trước** khi kiểm tra trạng thái/quyền sở hữu
  (tránh 2 request đồng thời cùng đọc trạng thái cũ).
- Thêm index `(branch_id, status, paid_at)` cho `payments` — trong lúc test
  migration `down()` phát hiện `payments.branch_id` trước đó không có index
  riêng nào backing 2 ràng buộc khoá ngoại, đã vá thêm.
- Cấu hình `pool` (max/min/acquire/idle) cho Sequelize theo từng môi trường.

### 3. `chore/docker-hardening` (merge tại `cff7ef4`)
Yêu cầu cụ thể của chủ dự án: MySQL chỉ bind `127.0.0.1:3306` (vẫn debug
được từ máy host), backend nối MySQL qua service name `mysql` trong mạng
Docker.

- `docker-compose.yml`: MySQL `ports: ["127.0.0.1:3306:3306"]`, thêm
  `healthcheck` (mysqladmin ping); backend/frontend thêm `restart:
  unless-stopped`.
- Container backend chạy quyền `USER node` (non-root).
- `.dockerignore` mới cho backend + frontend — chặn `.env`, `node_modules`,
  `.git` lọt vào image.
- **2 lỗi có sẵn từ trước, không liên quan phạm vi hardening, phát hiện khi
  test thật** (`docker compose up --build` trước đó **chưa từng chạy được**):
  thiếu đường dẫn `dockerfile:` trong compose, và `DB_HOST` sai (đọc
  `localhost` từ `.env` dev thay vì `mysql`) — đã sửa cùng đợt, có báo lại
  minh bạch với chủ dự án.
- Đã test thật: bật Docker Desktop, `docker compose up --build` chạy được
  hết end-to-end (mysql healthy → backend connect → frontend serve).

### 4. `chore/frontend-resilience` (merge tại `9051666`)
Nguồn: phần "xử lý lỗi/observability còn sơ khai" trong
`../01-audit/StabilityAudit.md`.

- `ErrorBoundary` (class component) bọc toàn bộ `<AppRoutes />` — có giao
  diện fallback tiếng Việt + nút tải lại. **Đã test trực quan thật trên
  trình duyệt** theo yêu cầu chủ dự án (route test tạm `/__test-error-boundary`,
  đã xoá sau khi xác nhận, `git diff` rỗng).
- Gộp nhiều request 401 đồng thời thành đúng 1 lần gọi `/refresh-token`
  (dedupe qua `refreshPromise` module-level trong `apiClient.js`), tránh gọi
  refresh thừa khi nhiều API chạy song song (`Promise.all`).
- `authEvents.js` (pub/sub tối giản) — khi refresh token thật sự hết hạn,
  báo ngay cho `AuthContext` để chuyển về màn hình đăng nhập, không cần đợi
  người dùng tự F5.
- Backend: bắt lỗi 404 trả đúng envelope JSON chuẩn `{success,data,message,errors}`
  thay vì HTML mặc định của Express; lỗi 500 không phải operational error chỉ
  hiện message thật khi `NODE_ENV !== 'production'`.

### 5. `feat/invoice-line-items` (merge tại `2aed2bf`)
Nguồn: yêu cầu trực tiếp của chủ dự án — hoá đơn hiện chỉ có 4 cột tổng hợp,
thiếu dữ liệu chi tiết từng dòng để sau này làm báo cáo doanh thu và tổng
kết nhập-tồn kho. Bảng `invoice_lines` đã có sẵn trong schema từ migration M3
nhưng chưa từng có model, chưa từng được ghi dữ liệu — nhánh này nối nó vào.

Phạm vi đã chốt với chủ dự án (4 câu hỏi khi lập plan): **không** thêm
thuế/VAT, **không** backfill hoá đơn cũ, **không** làm báo cáo mới, **không**
làm UI xem hoá đơn ở frontend — chỉ xây nền tảng ghi dữ liệu itemized.

- Model mới `backend/src/models/InvoiceLine.js`, đăng ký + quan hệ
  `Invoice.hasMany(InvoiceLine, {as:'lines'})` trong `models/index.js`.
- `PaymentService.checkout` ghi dòng chi tiết trong cùng transaction lúc
  thanh toán: 1 dòng `court_time`, N dòng `product` (từ `sessionExtras`),
  1 dòng `discount` (amount âm) nếu có giảm giá. Re-checkout (idempotency
  retry) xoá dòng cũ rồi dựng lại, không nhân đôi.
- **Bằng chứng test thật:** checkout thật qua API (mở sân → gọi 2 phụ kiện →
  giảm giá 10.000đ) → đúng 4 dòng, `SUM(amount)` khớp chính xác
  `invoices.total_amount` (70.000 = 70.000); test riêng nhánh re-checkout
  (xoá Payment giả lập retry, checkout lại với idempotency key khác) → hoá
  đơn được tái sử dụng, `invoice_lines` không nhân đôi; xác nhận hoá đơn tạo
  trước nhánh này không có dòng mới nào (đúng quyết định không backfill).
  `npm test` 38/38 pass.

**Việc còn lại:** báo cáo doanh thu/tồn kho tiêu thụ `invoice_lines` — đã
code + test xong, xem mục 7 bên dưới (`feat/invoice-reporting`).

### 6. `feat/retail-catalog-inventory` (merge tại `124f108`, fast-forward)
Nguồn: định hướng hệ thống của chủ dự án — 3 trụ cột (thuê sân / bán lẻ dụng
cụ cầu lông / quản lý kho cho bán lẻ). Plan đầy đủ ở
`07-ke-hoach-ban-le-phu-kien.md`. Sửa lại schema catalog M2 (từng suýt bị xoá
nhầm coi là dead code — xem đính chính ở `01-ke-hoach-dead-code-cleanup.md`)
để dùng thật, và tổng quát hoá ledger kho M4 để dùng chung cho cả 2 trụ.

Quyết định đã chốt qua trao đổi: kho dùng chung ledger (không tách riêng),
biến thể sản phẩm đầy đủ size+màu, cần POS checkout thật ngay đợt đầu,
catalog dùng chung toàn chuỗi nhưng tồn kho tách theo từng chi nhánh, nhập
kho hỗ trợ sản phẩm bán lẻ ngay từ đầu.

- Migration `20260816100001-retail-catalog-inventory.js`: xoá data snapshot
  chết của M2 (2026-08-05), bỏ `branch_id` khỏi `products`/`product_categories`
  (catalog dùng chung toàn chuỗi), bỏ `product_variants.stock_quantity` (thiếu
  chiều chi nhánh — lỗi thiết kế M2 gốc), thêm `size`/`color`, bảng mới
  `product_stocks` (tồn kho theo chi nhánh, cùng mẫu `extra_stocks`), tổng
  quát hoá `stock_movements`/`goods_receipt_items` nhận cả `extra_id` lẫn
  `product_variant_id` (CHECK đúng 1 trong 2), `invoices.session_id` cho phép
  NULL + CHECK loại trừ lẫn nhau với `sales_order_id` (bán lẻ không gắn phiên
  sân). Đã test `db:migrate`/`db:migrate:undo` sạch trên DB dev thật.
- Model mới: `Product`, `ProductVariant`, `ProductCategory`, `ProductStock`,
  `SalesOrder`, `SalesOrderLine` + associations trong `models/index.js`.
  `Invoice.salesOrderId` (từng coi là cột mồ côi) nay dùng thật, trỏ đơn bán
  lẻ khi checkout.
- `InventoryService.postMovement` tổng quát hoá nhận `extraId` HOẶC
  `productVariantId` (đúng 1 trong 2) — giữ nguyên 100% hành vi cũ cho
  `extraId`, có test hồi quy trước/sau khi sửa. `GoodsReceiptService` tổng
  quát hoá tương tự.
- `SalesOrderService` mới: tạo đơn (channel `pos`) → thêm/xoá dòng (trừ/hoàn
  kho ngay, giống mẫu `AccessoryService.addSessionExtra`) → checkout (tạo
  `Invoice`+`Payment`+`invoice_lines`, tái dùng hạ tầng từ
  `feat/invoice-line-items`, không tạo cơ chế hoá đơn riêng).
- Route mới `/api/v1/product-categories`, `/api/v1/products`,
  `/api/v1/sales-orders`, `/api/v1/inventory/product-stock-levels`.
- **Bằng chứng test thật** (server thật, API thật, DB dev thật): tạo danh
  mục → sản phẩm 2 biến thể (size M/L) → nhập kho (goods receipt) → tồn kho
  đúng theo chi nhánh → tạo đơn bán lẻ → thêm 2 dòng → tồn kho trừ đúng →
  checkout (giảm giá 100.000đ) → `invoice_lines` đúng 3 dòng, `SUM(amount)`
  khớp `totalAmount` (650.000), `invoice.sessionId = NULL`,
  `invoice.salesOrderId` đúng đơn; test lại idempotency checkout (gọi lại
  cùng key → cùng invoice, không tạo trùng); test xoá dòng → hoàn kho đúng;
  test bán vượt tồn kho → bị chặn đúng lỗi 400. **Hồi quy trụ 1**: goods
  receipt cho `extraId` vẫn cộng kho đúng sau khi generalize; mở sân walk-in
  → checkout qua `PaymentService.checkout` vẫn tạo hoá đơn đúng (CHECK
  constraint mới không chặn nhầm luồng cũ). `npm test` 38/38 pass trong suốt
  quá trình. Đã dọn sạch toàn bộ dữ liệu test khỏi DB dev sau khi xong.
- **2 lỗi phát hiện lúc test, đã sửa ngay:** model `GoodsReceiptItem`/
  `StockMovement` quên cập nhật `extraId` sang nullable sau migration (gây lỗi
  `notNull Violation` khi nhập kho sản phẩm bán lẻ); model `SalesOrder` khai
  `version: true` nhưng migration quên thêm cột — đã vá migration + model,
  test lại xác nhận đúng.

**Frontend:** đã xong, test qua UI thật trên trình duyệt (không chỉ đọc code).

- Trang mới `/retail` ("Bán Lẻ" trên sidebar/mobile nav), 3 tab: **Bán hàng**
  (POS — chọn sản phẩm theo danh mục, giỏ hàng, giảm giá, thanh toán, huỷ
  giỏ hoàn kho), **Kho bán lẻ** (grid tồn kho theo chi nhánh + form nhập
  kho), **Danh mục sản phẩm** (CRUD category/product/variant — chỉ
  admin/branch_manager thấy tab này, POS + kho mọi nhân viên đều dùng được).
- `apiServices.js` thêm `productCategoryService`, `productService`,
  `salesOrderService`, mở rộng `inventoryService.getProductStockLevels`.
- Thêm seeder `20260816200001-seed-retail-sample-products.js` — 4 danh mục,
  7 sản phẩm, 11 biến thể mẫu (vợt, áo 2 màu × 2 size, quần, quấn cán, túi
  vợt, băng cổ tay), có tồn kho ban đầu qua phiếu nhập kho thật — dùng để
  demo/test tay, theo đúng mẫu seeder inventory trước đó (tra id bằng khoá
  tự nhiên, guard chống chạy đè lên dữ liệu thật).
- **Test thật qua Browser** (đăng nhập admin thật, không giả lập): vào
  `/retail` → tab Bán hàng, bấm thêm "Quấn Cán Vợt Yonex" vào giỏ (network
  log xác nhận `POST /sales-orders` + `POST .../lines` đều `201`) → bấm
  Thanh toán (`POST .../checkout` → `201`, banner "Thanh toán thành công —
  Hoá đơn BD-1-00000025" hiện đúng) → sang tab Kho bán lẻ, gọi API tồn kho
  xác nhận số dư giảm đúng 60→59 → tab Danh mục sản phẩm hiển thị đúng 7 sản
  phẩm/4 danh mục, modal "Thêm Danh Mục" mở đúng. Không có lỗi console.
  `npm test` 38/38 pass sau cùng. Đã dọn sạch đơn/hoá đơn test tạo qua UI,
  khôi phục lại tồn kho.

**Lịch sử đơn bán lẻ (bổ sung theo yêu cầu):** thêm tab "🛍️ Bán Lẻ" vào
trang `/history` sẵn có (cùng chỗ xem lịch sử phiên chơi/đặt sân) — lọc theo
ngày/trạng thái, bảng hiển thị hoá đơn/thời gian/khách hàng/nhân viên
bán/sản phẩm/tổng tiền/trạng thái thanh toán, cùng khuôn mẫu tab "Phiên
Chơi" đã có.

- `SalesOrderService.listOrders` mới (phân trang, lọc `status`/`from`/`to`,
  include đủ `lines`+`variant`+`product`, `customer`, `cashier`→`user`,
  `invoice`→`payment`) + route `GET /api/v1/sales-orders`.
- Test thật qua trình duyệt: tab hiện đúng "2 đơn hàng" thật đang có trong DB
  dev (1 đơn đã thanh toán hoá đơn `BD-1-00000026` hiển thị đúng tên sản
  phẩm/số lượng/tổng tiền/badge "Đã thanh toán", 1 đơn đang mở chưa
  checkout). Không lỗi console. `npm test` 38/38 pass.

**Đính chính thứ tự (2026-08-16):** bản trước của file này để
`feat/invoice-line-items` (mục 5) ở mục "chưa merge — chờ duyệt", **sai** —
tra lại `git log` xác nhận nhánh đó đã merge vào `main` tại `2aed2bf`
**trước khi có phiên làm việc dựng nhánh `feat/retail-catalog-inventory`**
(mục này). Đây là lý do `SalesOrderService.checkout` ở mục này có sẵn
`InvoiceLine` để tái dùng ngay — không phải trùng hợp.

Commit thành 2 phần: `08af2e9` (đính chính docs) + `124f108` (toàn bộ backend
+ frontend + seeder). Merge vào `main` bằng fast-forward (không có commit
merge riêng, không conflict) — `124f108` chính là commit đầu `main` sau khi
merge. `main` vẫn **chưa push lên `origin`**, giống mọi nhánh trước.

### 7. `feat/invoice-reporting` (merge tại `8423f2b`, fast-forward)
Nguồn: đích cuối của `feat/invoice-line-items` (mục 5) — báo cáo doanh thu
chi tiết + đối chiếu nhập-tồn kho. Plan đầy đủ (4 câu hỏi thiết kế đã trả
lời) ở `04-ke-hoach-invoice-reporting.md`.

- `GET /reports/revenue-breakdown` — doanh thu theo kỳ, tách 4 nguồn (tiền
  sân / phụ kiện trong sân / bán lẻ quầy / giảm giá) qua `line_kind` +
  `reference_type` của `invoice_lines`; `compareBranches=true` (chỉ admin)
  group theo từng chi nhánh; kèm danh sách chi tiết từng dòng giảm giá
  (hoá đơn + tên nhân viên, **không có** trường lý do — dữ liệu chưa được
  lưu, đây là giới hạn có chủ đích, không phải thiếu sót).
- `GET /reports/inventory-reconciliation` — dùng `stock_movements` làm
  nguồn chính (đầy đủ từ 2026-08-15, không bị giới hạn "chưa backfill" như
  `invoice_lines`): nhập/bán(sổ kho)/trả lại/điều chỉnh theo item × chi
  nhánh, đối chiếu với bán theo hoá đơn (chỉ từ 2026-08-16) — chênh lệch là
  tín hiệu "đã trừ kho nhưng chưa từng thanh toán" (giỏ hàng/phiên bỏ dở),
  không phải lỗi sổ kho nội bộ.
- Frontend: 2 tab mới trong `Reports` ("Doanh thu chi tiết", "Đối chiếu
  kho"), tách `ReportsPage.jsx` cũ thành `OverviewTab.jsx` (nội dung gốc,
  không đổi hành vi) + 2 tab mới, dùng chung khuôn mẫu tab đã có ở
  Accessories/Retail/History.
- **Bằng chứng test thật** (server thật, API thật, DB dev thật, trình
  duyệt thật): gọi `revenue-breakdown` xác nhận đúng 4 nhóm nguồn + chi
  tiết giảm giá kèm tên nhân viên; `compareBranches=true` trả đúng
  `branchId` trên mọi dòng. Test đối chiếu kho phát hiện đúng 2 lệch thật
  đang có trong DB dev (dữ liệu lịch sử trước mốc backfill) — **phát hiện
  và vá ngay 1 bug lúc test**: công thức lệch ban đầu không trừ số đã trả
  lại (`qtyReturned`), khiến 1 sản phẩm thêm-giỏ-rồi-xoá bị báo nhầm lệch
  10 dù tồn kho ròng không đổi — sửa xong, test lại đúng 0. Test cố ý tạo
  lệch thật (mở giỏ hàng, thêm 4 sản phẩm, **không checkout**) → báo cáo
  phát hiện đúng chênh lệch = 4, dọn sạch sau khi xác nhận. Test qua trình
  duyệt: cả 2 tab mới hiển thị đúng dữ liệu khớp API, tab Tổng quan cũ
  không hồi quy, không lỗi console. `npm test` 38/38 pass xuyên suốt.

**Bổ sung theo yêu cầu chủ dự án — dữ liệu mẫu + dashboard dùng dữ liệu
thật:**

- Seeder mới `20260816300001-seed-sample-sales-history.js` — 14 giao dịch
  bán lẻ trải dài 7 ngày qua, cả 3 chi nhánh (bao gồm seed tồn kho ban đầu
  cho chi nhánh 2/3 vốn chưa có), vài đơn có giảm giá — ghi trực tiếp bằng
  SQL tính tay trong 1 transaction (dùng `LAST_INSERT_ID()` để lấy id vừa
  tạo, không tra lại bằng `created_at` vì Date object qua replacements bị
  lệch múi giờ so với giá trị mysql2 tự serialize lúc INSERT — phát hiện
  lỗi này ngay lần chạy đầu, đã dọn dữ liệu dở dang và sửa lại bằng
  transaction trước khi chạy lại thành công). Kiểm tra lại: `revenue-breakdown`
  giờ có 23 dòng trải 3 chi nhánh, 5 dòng giảm giá; `inventory-reconciliation`
  có 15 sản phẩm phát sinh.
- **`DashboardPage.jsx` viết lại hoàn toàn — bỏ 100% dữ liệu hardcode**,
  phát hiện lúc rà lại code cũ (không phải chỉ theo yêu cầu suông):
  - "Trạng Thái Sân Hôm Nay" trước đó là mảng tên sân **giả** cứng trong
    code (`'Sân 01 - BWF Arena'`...), không khớp tên sân thật, luôn hiện
    "Sẵn sàng" — thay bằng `courtService.getAllCourts()` (đã có sẵn field
    `state` tính từ phiên đang mở, dùng luôn, không cần API mới).
  - "Cảnh Báo Kho Thiết Bị" trước đó là 3 dòng text **giả** cứng
    ("Pocari/RedBull còn 12 chai"...) — sản phẩm còn không tồn tại trong dữ
    liệu thật — thay bằng dữ liệu tồn kho thấp thật (gộp cả phụ kiện sân +
    bán lẻ).
  - **Bug thật phát hiện lúc sửa:** `stats.map()` không bao giờ chạy vì
    code cũ kiểm tra `dashboardRes.success` (luôn `undefined` — cờ `success`
    nằm ở `dashboardRes.data.success`, không phải cấp ngoài của response
    axios) — nghĩa là khối thẻ số liệu đầu trang **chưa từng hiển thị**
    trong thực tế dùng, kể cả trước khi tôi đụng vào. Biểu đồ doanh thu
    cũng luôn rỗng — code đọc `dataKey="name"` nhưng API trả về field
    `date`, không có field nào tên `name`. Cả 2 đã sửa.
  - **Bug thật thứ 3, phát hiện lúc test bằng browser:** `InventoryService.getLowStockCount`
    đếm nhầm cả phụ kiện đã bị xoá mềm (soft-delete) là "sắp hết hàng" —
    include không giới hạn `paranoid` khiến các dòng `extra_stocks` trỏ tới
    phụ kiện đã xoá trả về `extra: null`, và `?? 5` biến `null` thành
    "dưới ngưỡng 5" một cách vô tình. Dashboard hiện "10 cảnh báo tồn kho
    thấp" trong khi thực tế là 0 — toàn bộ 10 dòng đều là rác test cũ
    ("Retest Khăn Lau" x8, đã xoá từ 2026-08-14). Đã sửa `getLowStockCount`
    lẫn `getLowStockCountForProducts` (lỗi tương tự), và gộp cả 2 vào
    `getDashboardSummary.lowStockCount` (trước đó chỉ tính phụ kiện sân,
    bỏ sót tồn kho bán lẻ thấp).
  - Test qua trình duyệt: đăng nhập admin thật, xác nhận cả 4 thẻ số liệu +
    biểu đồ + trạng thái sân (tên thật) + cảnh báo kho (đúng "không có sản
    phẩm nào sắp hết" sau khi sửa bug) đều hiển thị đúng, không lỗi console.
    `npm test` 38/38 pass.

Commit thành 2 phần: `e39650e` (2 báo cáo mới + frontend) + `8423f2b` (dữ
liệu mẫu + Dashboard dùng dữ liệu thật). Merge vào `main` bằng fast-forward
(không conflict) — `8423f2b` chính là commit đầu `main` sau khi merge.
`main` vẫn **chưa push lên `origin`**, giống mọi nhánh trước.

### 8. `fix/branch-timezone` (merge tại `3ce672d`, fast-forward)
Nguồn: `02-ke-hoach-branch-timezone.md` — `dateTime.js` luôn tính "hôm
nay"/"giờ hiện tại" theo giờ máy chạy server, bỏ qua cột `branch.timezone`
đã có sẵn trong schema nhưng chưa nơi nào đọc tới.

- `backend/src/utils/dateTime.js` — `localDateString`/`localTimeString`/
  `startOfLocalDay`/`endOfLocalDay` nay nhận thêm tham số `timezone` (mặc
  định `Asia/Ho_Chi_Minh` nếu không truyền, không phá chỗ gọi cũ), dùng
  `Intl.DateTimeFormat` để lấy đúng năm/tháng/ngày/giờ theo múi giờ chỉ định
  thay vì `date.getFullYear()`/`getHours()` (luôn đọc theo múi giờ hệ điều
  hành). `startOfLocalDay`/`endOfLocalDay` dùng thêm kỹ thuật "đoán rồi hiệu
  chỉnh" (`zonedTimeToUtc`) để tính đúng mốc UTC thật ứng với nửa đêm địa
  phương, kể cả múi giờ có DST.
- `CourtService.updateCourtStatus` — include thêm `branch` khi lấy `court`,
  truyền `court.branch.timezone` vào `localDateString`/`localTimeString` khi
  đếm lịch đặt sắp tới.
- `ReportService.getDashboardSummary` — query thêm `Branch.findByPk(branchId)`,
  truyền `branch.timezone` vào `startOfLocalDay`/`endOfLocalDay` khi lọc
  doanh thu "hôm nay".
- **Bằng chứng test thật:** `npm test` 38/38 pass (bao gồm `dateTime.test.js`
  cũ, không gãy do tham số mới có default). Test tay bằng script Node nối
  thẳng DB dev thật: đổi tạm `timezone` chi nhánh 1 sang `Pacific/Kiritimati`
  (UTC+14, chọn múi giờ lệch xa để thấy khác biệt ngay tại thời điểm test mà
  không cần đợi tới khung giờ 00:00-07:00 giờ VN), xác nhận `startOfLocalDay`/
  `localDateString` trả đúng ngày/mốc UTC theo múi giờ mới, rồi trả lại
  `Asia/Ho_Chi_Minh` như cũ. Gọi API thật qua server đang chạy: `GET
  /reports/dashboard` với chi nhánh mặc định (giờ VN) vẫn trả `todayRevenue`
  đúng như trước (hồi quy không đổi hành vi phổ biến nhất); `PUT
  /courts/4/status` (chuyển `maintenance`) chạy qua đúng nhánh code mới có
  `branch.timezone`, không lỗi, chặn đúng vì còn 3 lịch đặt sắp tới (logic
  nghiệp vụ giữ nguyên).

Merge vào `main` bằng fast-forward (không conflict) — `3ce672d` chính là
commit đầu `main` sau khi merge.

### 9. `perf/frontend-code-splitting` (merge tại `c617844`)
Nguồn: `03-ke-hoach-frontend-code-splitting.md` — `AppRoutes.jsx` import tĩnh
toàn bộ 14 trang vào 1 bundle JS ban đầu (~853KB theo audit
`../01-audit/StabilityAudit.md`), khách chỉ vào trang chủ đặt sân vẫn phải
tải cả code `SettingsPage`/`ReportsPage` mà không có quyền vào.

- `frontend/src/routes/AppRoutes.jsx` — 12/14 trang chuyển sang
  `React.lazy(() => import(...))`: `RegisterPage`, `ForgotPasswordPage`,
  `ResetPasswordPage`, `DashboardPage`, `CourtsPage`, `BookingsPage`,
  `AccessoriesPage`, `RetailPage`, `CustomersPage`, `EmployeesPage`,
  `ReportsPage`, `SettingsPage`, `HistoryPage`, `MyBookingsPage`. Giữ static
  import `HomePage` + `LoginPage` (2 điểm vào phổ biến nhất). Bọc `<Routes>`
  trong `<Suspense fallback={<RouteFallback />}>` — fallback tái dùng đúng
  khuôn mẫu "⏳ Đang tải..." đã có sẵn khắp các trang, không thêm thư viện
  mới. `ErrorBoundary` có sẵn từ `chore/frontend-resilience` đã bọc ngoài
  `<AppRoutes />`, bắt được cả lỗi tải chunk thất bại, không cần thêm boundary
  riêng.
- Không đụng `vite.config.js` — Vite tự tách chunk theo `import()` động, không
  cần `manualChunks`.
- **Bằng chứng test thật:** `npm run build` — bundle chính giảm từ **853.07 kB
  → 272.95 kB** (gzip 226.65 kB → 86.19 kB), hết cảnh báo ">500kB sau khi
  minify"; `dist/assets/` có 13 chunk riêng theo từng trang (3.87–32.75 kB) +
  1 chunk dùng chung `chartColors`/recharts (372.79 kB, chỉ tải khi vào
  Dashboard/Reports). `npm test` (Vitest) 8/8 pass. Test qua trình duyệt thật
  trên **production build** (`npm run preview`, không phải dev server — dev
  server không phản ánh đúng hành vi chunk): đăng nhập admin thật, dùng
  `performance.getEntriesByType('resource')` xác nhận trang chủ/login chỉ tải
  đúng 1 file `index-*.js`; vào lần lượt Dashboard → Cài Đặt → Báo Cáo → Bán
  Lẻ, mỗi lần chuyển trang chỉ thêm đúng chunk của trang đó (`DashboardPage`+
  `chartColors`, rồi `SettingsPage`, rồi `ReportsPage`+`UIComponents`, rồi
  `RetailPage`) — không chunk nào của các trang chưa ghé thăm
  (Courts/Bookings/Accessories/Customers/Employees/History) bị tải thừa;
  không lỗi console xuyên suốt.

Nhánh này và `fix/branch-timezone` (mục 8) đều tách từ cùng 1 điểm trên
`main` (2 vấn đề độc lập, không gộp chung nhánh theo yêu cầu chủ dự án) nên
merge nhánh này **không fast-forward được** — có 1 commit merge thật
(`c617844`), conflict duy nhất ở chính file `00-tien-do.md` này (cả 2 nhánh
cùng thêm mục mới), gộp tay giữ lại đầy đủ nội dung mục 8 lẫn mục 9. Sau khi
merge: `npm test` backend 38/38 pass, `npm test` frontend 8/8 pass (chạy lại
trên trạng thái đã gộp cả 2 nhánh, không chỉ test riêng từng nhánh).

### 10. `feat/void-invoice` (merge tại `9acb824`)
Nguồn: mục 5.2 `../01-audit/ProjectGapsAndDirection.md` — `Payment.status`
có sẵn `refunded`, `Invoice.status` có sẵn `void` trong enum từ lúc thiết kế
nhưng **0 dòng code dùng tới** — nhân viên checkout nhầm không có cách nào
sửa ngoài sửa DB tay. Phạm vi đã chốt với chủ dự án (backlog Nhóm B mục 3,
xem `05-backlog-nhom-b.md`): chỉ huỷ **toàn bộ** hoá đơn (không hoàn từng
dòng), chỉ `admin`/`branch_manager`, phải trừ lại `Customer.totalSpent`/
`loyaltyTier`.

- `PaymentService.voidInvoice()` mới: khoá `invoice`+`payment`, guard trạng
  thái (chỉ void hoá đơn `paid`; void 2 lần → 409; void hoá đơn chưa thanh
  toán → 400); trả kho tự động cho hoá đơn bán lẻ qua
  `InventoryService.postMovement(type: 'sale_return')` — hoá đơn phiên sân
  **không** trả kho vì phụ kiện đã tiêu thụ lúc chơi, không phải hàng bán lẻ
  nhập lại kệ được; trừ lại `totalSpent`/tính lại `loyaltyTier` cho **cả 2**
  luồng checkout (phiên sân lẫn đơn bán lẻ — lúc code phát hiện
  `SalesOrderService.checkout` cũng cộng `totalSpent`, không chỉ
  `PaymentService.checkout` như audit gốc chỉ nhắc tới); ghi
  `AuditService` action `invoice.voided` kèm lý do bắt buộc.
- Gộp công thức tính hạng hội viên (lặp lại 3 nơi: checkout, webhook, void)
  vào `utils/loyalty.js` dùng chung. Tiện thể áp khuôn rollback-an-toàn
  (`transaction.finished`, mẫu từ `26ad904`) cho `PaymentService.checkout`,
  vốn chưa có.
- Route `POST /invoices/:id/void`, chỉ `admin`/`branch_manager`.
- Frontend: nút "Huỷ hoá đơn" + modal bắt buộc nhập lý do ở `HistoryPage`
  (tab Phiên Chơi + Bán Lẻ), chỉ hiện với `admin`/`branch_manager`.
- **Bằng chứng test thật** (server thật, API thật, DB dev thật): void hoá
  đơn bán lẻ 105.000đ → `totalSpent` khách giảm đúng 105.000→0, tồn kho trả
  đúng 29→32; void hoá đơn phiên sân không đụng tồn kho (đúng thiết kế);
  double-void → 409; void hoá đơn `issued` → 400; role `employee` gọi API
  → 403. Test qua trình duyệt thật: đăng nhập admin, huỷ hoá đơn ở
  `/history`, badge đổi "Đã huỷ" ngay, không lỗi console. Đã dọn sạch dữ
  liệu test khỏi DB dev sau khi xong. `npm test`: backend 121/121, frontend
  46/46.

### 11. `feat/activity-log-screen` (merge tại `2ea7ae2`)
Nguồn: mục 1.2 `../01-audit/ProjectGapsAndDirection.md` — `AuditService.record`
ghi vào `activity_logs` ở **26 điểm/8 service** (hầu như mọi thao tác
tạo/sửa/hủy quan trọng) nhưng chỉ có đúng 1 API đọc lại
(`GET /employees/:id/activity-logs`, khoá cứng theo 1 `employeeId`) và
**không trang frontend nào** gọi tới — dữ liệu ghi rất đầy đủ nhưng không ai
xem được qua giao diện, chỉ truy vấn thẳng DB.

- `AuditService.list()` mới: endpoint riêng cho màn hình xem toàn chi
  nhánh (không đụng endpoint cũ, giữ nguyên không breaking) — phân trang
  thật, lọc `action`/`targetType`/khoảng ngày theo giờ chi nhánh (khuôn
  `startOfLocalDay`/`endOfLocalDay` đã chuẩn hoá ở `26ad904`), include đủ
  `employee`/`user`/`branch` để hiển thị tên thay vì chỉ id.
- Route `GET /activity-logs`, chỉ `admin`/`branch_manager`.
- Frontend: trang mới `/activity-log`, theo đúng khuôn `HistoryPage.jsx`
  (bảng + bộ lọc + phân trang), nút "Xem chi tiết" mở modal hiện
  `oldValues`/`newValues` dạng JSON — lần đầu dữ liệu này xem được qua giao
  diện. Thêm mục nav, chỉ `admin`/`branch_manager`.
- **Bằng chứng test thật:** API trả đúng 578 dòng log thật đang có trong DB
  dev kèm tên người thao tác/chi nhánh; lọc `action`/`targetType` đúng kết
  quả; role `employee` → 403 (API lẫn UI — không thấy mục nav, gõ thẳng URL
  bị `ProtectedRoute` đá về `/courts`). Test qua trình duyệt thật: xem đúng
  log `invoice.voided` vừa tạo ở nhánh mục 10, modal chi tiết hiện đúng
  JSON, không lỗi console. `npm test`: backend 121/121, frontend 46/46.

Mục 10 và 11 đều tách từ cùng điểm trên `main` (2 việc độc lập, mỗi việc 1
nhánh riêng) — merge lần lượt bằng `--no-ff` (có commit merge thật cho mỗi
nhánh, không conflict — 2 nhánh chỉ chung đúng 1 file `apiServices.js`,
mỗi nhánh thêm 1 khối hàm riêng biệt nên git tự gộp được). Sau khi merge cả
2: `npm test` backend 121/121, frontend 46/46 — chạy trên trạng thái đã gộp,
không chỉ test riêng từng nhánh. `main` đã được push lên `origin` sau đó.

### 12. `feat/realtime-event-bus` (merge tại `a7c21ad`)
Nguồn: `../01-audit/RealtimeCourtSync.md` — mở/đóng/chuyển sân ở thiết bị A
không tự cập nhật cho thiết bị B đang xem cùng trang Sân, phải tự F5. Theo
đúng phương án đã chọn trong audit (SSE, không phải polling/WebSocket) và
build thành **event bus dùng chung** ngay từ đầu (không riêng trang Sân) để
mở rộng sau này chỉ cần thêm `emit()` ở service khác, không phải làm lại
nền tảng.

- `utils/realtimeBus.js`: bọc `EventEmitter` built-in của Node, singleton
  dùng chung giữa nơi phát (services, ngay sau `transaction.commit()`) và
  nơi lắng nghe (route SSE). **Chỉ đúng khi có 1 tiến trình backend** — ghi
  rõ giới hạn này cho lúc scale ngang sau này (cần đổi sang Redis pub/sub).
- `middleware/sseAuthMiddleware.js`: biến thể `authMiddleware` nhận token
  qua query string (`EventSource` của trình duyệt không set được header tuỳ
  ý), không sửa `authMiddleware.js` gốc.
- `routes/realtimeRoutes.js` + `controllers/realtimeController.js`:
  `GET /realtime/stream` — ánh xạ `branchId` từ query sang header
  `X-Branch-Id` để dùng lại nguyên `branchContextMiddleware`, đóng chủ động
  sau ~20 phút (khớp vòng đời access token 15 phút), lọc sự kiện đúng
  `branchId` của kết nối.
- `CourtService.js`: emit `court:updated` ngay sau `transaction.commit()`
  ở `openCourt`/`transferCourt`/`updateCourtStatus`.
- **Phát hiện lúc test, không có trong plan gốc:** nút "Đóng Sân & Tính
  Tiền" trên UI thực ra gọi thẳng `PaymentService.checkout` (tự động đóng
  session như tác dụng phụ khi `status === 'playing'`), **không** gọi
  `CourtService.closeCourt` — route đó tồn tại (`courtService.closeCourt`
  ở `apiServices.js`) nhưng **không frontend nào dùng tới**. Test 2 tab đầu
  tiên cho thấy đóng sân không đồng bộ sang tab kia; nguyên nhân là thiếu
  đúng điểm emit — đã vá bằng cách thêm `realtimeBus.emit(...)` vào
  `PaymentService.checkout` (không phải `closeCourt`), verify lại xác nhận
  đúng. Đây là ví dụ cụ thể cho nguyên tắc (c) trong `RealtimeCourtSync.md`
  (chỉ emit sau khi biết chắc trạng thái đã đổi thật) — điểm đổi trạng thái
  sân thật sự nằm ở service nào không phải lúc nào cũng trùng với route có
  tên nghe hợp lý nhất.
- Frontend: `services/realtimeClient.js` (client SSE dùng chung, tự đóng +
  mở lại bằng token mới khi lỗi/mất kết nối) + wiring vào `CourtsPage.jsx`
  — nhận sự kiện luôn `fetchCourts()` lại toàn bộ (không tự ráp state từ
  payload, tránh sự kiện đến sai thứ tự làm UI kẹt sai trạng thái — nguyên
  tắc (a)), refetch thêm khi tab quay lại foreground (`visibilitychange`,
  nguyên tắc (b)).
- **Bằng chứng test thật** (server thật, DB dev thật, 2 tab trình duyệt
  thật hoàn toàn độc lập — 1 tab không hề được front/tương tác trong lúc
  tab kia thao tác, loại trừ khả năng cập nhật do `visibilitychange` thay
  vì do SSE thật): mở sân ở tab A → tab B tự hiện đúng tên khách trong
  ~2 giây, không cần F5; đóng sân & thanh toán ở tab B → tab A tự về
  "Trống". Cách ly theo chi nhánh xác nhận qua SSE thật bằng `curl`: kết
  nối tới chi nhánh 2, mở sân ở chi nhánh 1 (không liên quan) → không nhận
  được gì; mở sân ở chi nhánh 2 → nhận đúng
  `event: court:updated / data: {"branchId":2,"courtId":5}`. `npm test`:
  backend 121/121, frontend 46/46. Đã dọn sạch toàn bộ sân/khách hàng test
  khỏi DB dev sau khi xong.

**Chưa làm ở nhánh này** (để lại cho lần mở rộng sau, không phải thiếu sót
— phạm vi đã chốt chỉ làm trang Sân trước): `BookingService`/
`AccessoryService`/`SalesOrderService` chưa emit sự kiện gì — cùng khuôn
transaction nên thêm sau chỉ tốn 1 dòng mỗi điểm, không cần sửa nền tảng.

Merge vào `main` bằng `--no-ff` (`a7c21ad`) — không conflict (nhánh này không
đụng file nào mà mục 10/11 đã sửa). `npm test` sau merge: backend 121/121,
frontend 46/46.

### 13. `fix/account-takeover-secret-leaks` (merge vào `main` ngày 13/09/2026)
Nguồn: nhóm sửa 1/6 của đợt kiểm tra trước deploy 12/09/2026 (`SEC-01`, `SEC-02`, `AUTH-01`,
`CFG-01`, `CFG-02`). Plan và kết quả đầy đủ: `13-ke-hoach-chan-chiem-tai-khoan.md`.

- **Không lộ bí mật qua lỗi:**
  - `errorHandler` không trả `err.errors` thô nữa (trước đây lộ `passwordHash` + `refreshToken` qua
    `instance`). Lỗi trùng trả 409, dữ liệu sai trả 400, kèm `[{ field, message }]`.
  - Model `User` mặc định không nạp hai trường bí mật; chỉ `AuthService` dùng `User.scope('withSecrets')`.
- **Bảng quyền sửa/xoá nhân viên** (`EmployeeService.assertCanManage`):
  - Quản lý chi nhánh chỉ đụng được nhân viên thường.
  - Không ai xoá được admin hay chính mình.
  - Bỏ sửa email qua `PUT /employees/:id`.
  - Trang Nhân viên ẩn nút tương ứng.
- **Tài khoản mẫu:** trang đăng nhập chỉ hiện ở dev, hoặc ở bản build với `VITE_SHOW_DEMO_ACCOUNTS=true`
  (không bao giờ kèm admin).
- **Cài mới an toàn:**
  - Migration `20260912100001-ensure-core-roles` tạo sẵn role lõi.
  - Seeder demo tự dừng khi `NODE_ENV=production`, trừ khi đặt `ALLOW_DEMO_SEED=true`.
  - `npm run create-admin` tạo admin đầu tiên.
- **JWT:** server từ chối secret mẫu hoặc hai secret trùng nhau. Refresh token lưu dạng sha256, nên mọi
  phiên cũ phải đăng nhập lại một lần.
- **Bằng chứng test thật:**
  - Trên code cũ đã tái hiện đủ chuỗi chiếm quyền: lỗi 500 lộ token admin → refresh ra token admin →
    `/reports/dashboard` trả 200.
  - Sau khi sửa, 17/17 kịch bản đạt: server + DB dev, trình duyệt thật, và 2 DB tạm (migrate 39/39,
    `create-admin`, chặn seed demo, khách đăng ký khi chưa seed, từ chối khởi động với secret yếu).
  - Jest 164/164, Vitest 49/49.
  - Đã dọn sạch dữ liệu test; DB tạm đã DROP.
- **Kiểm tra lại trước khi merge (13/09):**
  - Bản checkout sạch của commit, không có `.env` (giống CI): Jest 164/164, Vitest 49/49, build thành
    công, bundle không chứa mật khẩu demo.
  - Smoke trên server dev bằng tài khoản seed, 5/5 đạt, không ghi dòng dữ liệu nào:
    - đổi email nhân viên → 400;
    - lỗi trùng SĐT thật từ MySQL → 409 sạch;
    - tự sửa/xoá tài khoản → 403;
    - đọc danh sách và refresh không lộ bí mật, token lưu dạng hash.

Merge vào `main` bằng `--no-ff`, không conflict (`main` không đổi kể từ khi tách nhánh).

### 14. `fix/payment-money-flows` (commit `085996f`, merge vào `main` ngày 14/09/2026 cùng mục 15)
Nguồn: nhóm sửa 2/6 của đợt kiểm tra trước deploy (`PAY-01`, `PAY-02`, `PAY-03`, `PAY-04`, `PAY-06`,
`PAY-09`), kèm `PAY-18`, phần CPU của `PAY-16` và một phần `PAY-13`/`PAY-19`. Plan và kết quả đầy đủ:
`14-ke-hoach-luong-tien.md`. Chủ dự án nói "code đi" mà không trả lời Q1–Q5, nên áp nguyên các đề xuất
của plan.

- **Chuyển khoản chỉ bật khi đủ cấu hình:**
  - cần đủ `PAYMENT_BANK_ID`, `PAYMENT_BANK_ACCOUNT_NO`, `PAYMENT_BANK_ACCOUNT_NAME` và
    `PAYMENT_WEBHOOK_SECRET` ≥ 32 ký tự;
  - thiếu thì QR không còn trỏ tài khoản demo nào, checkout sân/POS/đơn online nhận `transfer` → 400;
  - `GET /public/branches` báo `transferEnabled`, trang đặt hàng và POS ẩn lựa chọn chuyển khoản.
- **Webhook đóng khi chưa cấu hình:** 503; sai/thiếu `X-Webhook-Secret` → 401 (so bằng
  `timingSafeEqual`, chạy trước validation). Bắt buộc `amount` khớp số tiền giao dịch. Mã giao dịch
  ngân hàng đã dùng cho giao dịch khác → 409; tiền về cho giao dịch đã huỷ → 409. Mọi lần từ chối ghi
  nhật ký `payment.webhook_rejected`.
- **Modal thanh toán ở trang Sân:** số tiền do server tính (`GET /sessions/:id` → `checkoutPreview`),
  checkout gửi lại `endTime` của số đó nên hoá đơn ra đúng số trên modal; modal hiện hoá đơn vừa tạo.
  Thẻ sân bỏ số "tạm tính" luôn nhân giá cao điểm.
- **Chuyển sân:** migration `20260913100001-court-session-billing-segments` (`billed_from`,
  `accrued_court_fee`). Mỗi lần chuyển chốt tiền đoạn vừa chơi theo giá sân nguồn; checkout, đóng sân
  và xem trước cùng dùng `calculateSessionCourtFee`.
- **Tính tiền sân theo khoảng giao với khung cao điểm** (bỏ lát 5 phút): đúng ở phút lẻ quanh mốc
  17:00/22:00, qua nửa đêm, múi giờ có DST; phiên 30 ngày tính xong dưới 50 ms.
- **Voucher:** đơn online chuyển khoản đang chờ trả tiền giữ lượt dùng mã; huỷ hoặc hết hạn thì nhả.
- **Giảm giá tay:** bắt buộc lý do (ghi vào dòng hoá đơn `Giảm giá: <lý do>` và nhật ký
  `payment.discount_applied`); `employee` tối đa theo setting `discount_policy` (mặc định 10%, admin sửa
  ở trang Cài đặt), vượt → 403; `branch_manager`/`admin` không giới hạn. Chuỗi `"false"` của
  `isDiscountPercent` không còn bị hiểu là %.
- **Khác plan:**
  - Bỏ migration thêm unique index `(provider, provider_reference)`: index `uk_payments_provider_reference`
    đã có từ migration `20260805000004`, migration mới vỡ "Duplicate key name" ngay lần chạy thử trên DB
    trống. Service vẫn kiểm mã dùng lại trước để trả 409 rõ ràng + ghi nhật ký.
  - POS không hiện con số trần cho `employee` (`GET /settings` chỉ admin đọc được); con số nằm trong
    thông báo 403 hiện nguyên văn.
  - Webhook tới giao dịch đã `paid` với mã giao dịch **khác**: 200, không cộng tiền, ghi nhật ký
    `already_paid` (plan chỉ nói trường hợp cùng mã) — trả 2xx để dịch vụ báo có không gửi lại liên tục.
  - Kiểm thử ghi/phá dữ liệu chạy trên **bản sao DB dev** (`bd_g2_clone`) thay vì DB dev, nên không có
    dữ liệu test nào phải dọn khỏi DB dev.
- **Bằng chứng test thật:**
  - Tái hiện trên code cũ (bản sao DB): QR trỏ `MB-0987654321`; webhook trần chỉ có `invoiceNo` → đơn
    thành đã trả; modal hiện 226.331đ trong khi hoá đơn 151.000đ; chuyển sang VIP bị tính 300.000đ thay
    vì 180.000đ; một khách dùng mã `perCustomerLimit = 1` hai lần; employee ra hoá đơn 0đ và chuỗi
    `"false"` bị tính 50%.
  - Sau khi sửa: 23/23 kịch bản API khi bật chuyển khoản, 4/4 khi tắt, 3/3 migration trên DB trống
    (40/40, undo/redo). Trình duyệt thật: modal 121.000đ = hoá đơn `BD-1-00000080`; POS vượt trần hiện
    đúng thông báo, trong trần kèm lý do thì thanh toán được; trang Cài đặt đổi trần 15% có hiệu lực ngay;
    lựa chọn chuyển khoản hiện/ẩn đúng theo cấu hình.
  - newman toàn bộ collection (`runWrites` + `runDestructive` + `webhookSecret`): 116 request, 330
    assertion, 0 lỗi.
  - Jest 231/231, Vitest 49/49, build frontend, `docs:build` khớp 1-1 112 route.
- **DB dev:** dump trước, rồi chạy migration `20260913100001` (40 migration). Smoke trên server dev 3/3:
  chuyển khoản tắt, webhook 503, đọc phiên chơi qua cột mới; không thêm dòng nào ở các bảng tiền.
- **Ghi nhận thêm, không sửa ở nhánh này:** script chuẩn bị của thư mục `18 · Payments` trong collection
  Postman chạy trước **mọi** request của thư mục, nên sau bước webhook nó mở thêm một phiên chơi không ai
  đóng (có từ trước nhánh này) — chỉ để lại một phiên treo trên DB dùng một lần.

### 15. `fix/customer-data-exposure` (commit `3b9185b`, merge vào `main` ngày 14/09/2026 cùng mục 14)
Nguồn: nhóm sửa 3/6 của đợt kiểm tra trước deploy 12/09/2026 (`SEC-03`, `SEC-04`, `SEC-05`, `SEC-10`, kèm
`SEC-11` và phần dành cho khách của `SEC-14`). Plan và kết quả đầy đủ: `15-ke-hoach-chan-lo-du-lieu-khach.md`.
Nhánh tách từ `main` @ `8b45c89`, nên chưa gồm nhóm 2 (mục 14).

- **Tài khoản khách không đọc được dữ liệu vận hành:**
  - `GET /courts`, `/courts/:id`, `/accessories`, `/accessories/:id`, `/products`, `/products/:id`,
    `/product-categories` chỉ cho nhân viên.
  - `branchContextMiddleware`: khách gửi `X-Branch-Id` → 403; `branch_manager`/`employee` thiếu dòng Employee → 403.
  - Khách xem chi tiết lịch không còn nhận `creator`.
- **Sửa lịch đặt:** chỉ nhân viên; body chỉ nhận sân/ngày/giờ, trường khác → 400 nêu tên trường. Form sửa lịch
  khoá ô khách hàng.
- **Đăng ký không tự nhận hồ sơ tại quầy trùng số:**
  - Tài khoản luôn có hồ sơ riêng (để trống SĐT nếu số đã thuộc hồ sơ khác); response giống nhau trong mọi trường hợp.
  - Nhân viên gộp tại quầy qua route mới `POST /customers/:id/merge-into-account`: nhãn + nút trên màn Khách hàng,
    nhật ký `customer.merged`. Tổng 113 route.
- **Bằng chứng test thật:**
  - Code `main` trên bản sao DB dev: tái hiện đủ 6 lỗi (R1–R6), 10/10.
  - Code nhánh:
    - API 20/20 (lần đầu 19/20 do script so JSON sai thứ tự khoá; đánh giá lại đạt, đã sửa script);
    - trình duyệt 4/4 kịch bản;
    - newman 118 request / 331 assertion / 0 lỗi;
    - smoke chỉ đọc trên DB dev 4/4, không thêm dòng nào.
  - Jest 208/208, Vitest 49/49, build, `docs:build` 113 route.
- **Còn hở đã biết:** kẻ gian đăng ký trước bằng một số chưa từng ra quầy — cần xác minh bằng OTP SMS.
- Không có migration.

**Gộp mục 14 + 15 rồi mới merge vào `main` (13–14/09/2026).** Hai nhánh cùng tách từ `8b45c89` và chưa từng
chạy chung, nên được gộp và test lại trên một nhánh riêng trước khi đụng tới `main`:
- **Nhánh `test/merge-fix-groups-1-3` tách từ `main`:**
  - nhóm 1 đã có sẵn trong `main` (merge không đổi gì);
  - merge `--no-ff` `fix/payment-money-flows` sạch;
  - merge `--no-ff` `fix/customer-data-exposure` xung đột ở đúng 2 file tài liệu: `CLAUDE.md` giữ cả hai đoạn,
    file này gộp dòng cập nhật và bảng "Chưa làm". Không file code nào xung đột; `openapi.yaml` sinh lại
    (113 route). Kèm một commit sửa thứ tự câu trong README Postman.
- **Test lại trên code gộp** (bản sao DB dev, DROP sau khi xong):
  - Jest 275/275 (231 + 44), Vitest 49/49, build, `docs:build` khớp 1-1 113 route;
  - DB trống: 40/40 migration, undo/redo migration của mục 14;
  - API mục 14: 23/23 khi bật chuyển khoản, 4/4 khi tắt; API mục 15: 20/20;
  - trình duyệt: modal thanh toán sân lấy số của server, nhãn chờ gộp ở màn Khách hàng, ô trần giảm giá ở trang
    Cài đặt, lựa chọn chuyển khoản ở trang Đặt hàng, dòng nhắc gộp ở trang Tài khoản — mọi request 200, không
    lỗi console;
  - newman trọn bộ kèm `webhookSecret`: 118 request, 331 assertion, 0 lỗi. Request "Chi tiết voucher" tự bỏ qua
    vì DB dev hiện không có voucher nào (gọi tay danh sách + chi tiết → 200);
  - smoke chỉ đọc trên server dev + DB dev: 3/3 (mục 14) + 4/4 (mục 15), không thêm dòng nào.
- **`main` được fast-forward lên nhánh tích hợp:** các merge `--no-ff` của từng nhóm nằm sẵn trong đó, nên
  `main` có đúng cây code đã test.

### 16. `fix/docker-deploy-readiness` (commit `1fc2aa1`, merge vào `main` ngày 25/09/2026 cùng mục 17)
Nguồn: nhóm sửa 4/6 của đợt kiểm tra trước deploy (`DEP-01`–`DEP-06`, `DEP-08`, `DEP-09`, `AUTH-02`, kèm
`DEP-07` vốn chưa được gán nhóm nào) + phần bảo vệ bản demo công khai. Plan và kết quả đầy đủ:
`16-ke-hoach-ha-tang-deploy.md`.

- **Đích deploy đã chốt:** bản demo portfolio, miễn phí, không gắn thẻ → 1 web service Render
  (`docker/app.Dockerfile`, backend phục vụ luôn frontend) + MySQL free của Aiven qua TLS. Oracle Free
  (bắt buộc thẻ) và Supabase (chỉ Postgres) đã loại. Cụm `docker compose` vẫn sửa cho chạy đúng.
- **Docker:** nginx proxy `/api` `/static` + SSE + SPA fallback; image tự chờ DB rồi migrate trước khi
  nhận request; luôn `NODE_ENV=production`; chạy bằng user `node`, ghi được sơ đồ sân (volume ở compose);
  dump SQL/`tests`/`docs` không vào image; Node 22 ở image và CI; compose không mở cổng ra ngoài
  `127.0.0.1`; `docker/.env.example`. Healthcheck MySQL cũ (`-h localhost`) làm backend restart lặp lúc
  khởi tạo lần đầu — đã sửa.
- **HTTP:** `trust proxy` theo `TRUST_PROXY_HOPS` (mặc định 0, compose/Render khai 1); CORS production
  mặc định đóng; kết nối DB TLS (`DB_SSL`, `DB_SSL_CA`, luôn kiểm chứng chứng chỉ).
- **Bản demo:** admin dùng mật khẩu bí mật `DEMO_ADMIN_PASSWORD` (repo công khai `Admin@123`);
  `DEMO_MODE` khoá đổi mật khẩu/SĐT/xoá của 6 tài khoản in trên trang đăng nhập; reset dữ liệu 03:00 mỗi
  đêm bằng GitHub Actions (`scripts/demo-reset.js`: xoá bảng → migrate → seed), app không có endpoint reset.
- **Bằng chứng test thật (Docker Desktop, MySQL 8.4):** tái hiện 4/4 lỗi trên code `main`; cụm compose:
  API qua nginx 31/31, rate limit A/B (tự đặt `X-Forwarded-For` không né được; code cũ làm client khác
  cũng bị 429), sơ đồ sân sống qua `down`/`up`; image Render trên MySQL bắt TLS +
  `sql_require_primary_key=ON`: migrate + seed chạy được, CA sai/thiếu bị từ chối, `create-admin` chạy
  được; reset 26–40 s. Jest 322/322, Vitest 49/49, build, `docs:build` 113 route; smoke dev không đổi.

### 17. `fix/counter-ops-bugs` (commit `932887e`, merge vào `main` ngày 25/09/2026 cùng mục 16)
Nguồn: nhóm sửa 5/6 của đợt kiểm tra trước deploy (`FE-01`, `FE-02`, `FE-03`, `DATA-01`, `RUN-01`). Plan
và kết quả đầy đủ: `17-ke-hoach-loi-thao-tac-tai-quay.md`.

- **Trang Sân:** khoá nút "Mở sân", "Thêm món", "Trả đồ", "Đổi sân" khi đang gửi (ref khoá ngay trong
  cùng tick); trả đồ gửi tuần tự.
- **Bán lẻ tại quầy:** tạo đơn tuần tự (1 đơn dù bấm nhanh nhiều sản phẩm); nhớ đơn đang mở qua đổi tab/F5
  (`sessionStorage` theo chi nhánh); route mới `POST /sales-orders/:id/cancel` hoàn kho cả đơn; job 5 phút
  huỷ + hoàn kho đơn POS bỏ dở quá 6 giờ. 114 route.
- **Giỏ hàng khách:** gộp giỏ chọn lúc chưa đăng nhập vào giỏ tài khoản khi đăng nhập/đăng ký (khác chi
  nhánh thì giỏ khách thắng); đăng ký quay lại đúng trang đang dở.
- **Hồ sơ khách đã xoá:** nhả số điện thoại (số cũ ghi nhật ký) — kể cả hồ sơ xoá từ trước còn kẹt số —
  nên mở sân/đặt sân/đăng ký bằng số đó chạy được; không xoá được hồ sơ đang gắn tài khoản (409).
- **Realtime:** server gửi sự kiện `ping` mỗi 25 giây; client refresh token trước khi mở lại, giãn cách
  thử lại 2 → 30 giây, tự phát hiện kết nối câm (60 giây), fetch lại khi kết nối được lại, hiện trạng thái
  mất kết nối. Kèm: server tạm vắng mặt (lỗi mạng/5xx) không còn làm người dùng bị đăng xuất.
- **Bằng chứng test thật:** tái hiện 4/4 trên code `main` (bản sao DB dev); sau khi sửa: API trên bản sao
  (huỷ đơn hoàn kho, các ca bị từ chối, job dọn đơn, số của hồ sơ đã xoá), trình duyệt thật (double-click và
  3 click cùng một tick đều ra đúng 1 request, POS qua đổi tab/F5/huỷ giỏ, tắt backend ~100 giây rồi bật
  lại: không bị đăng xuất, tự kết nối lại, nhận cập nhật từ máy khác), newman trọn bộ 120 request / 334
  assertion / 0 lỗi. Jest 291/291, Vitest 61/61, build, `docs:build` 114 route; smoke DB dev không ghi dòng
  nào. Chưa kiểm được trên trình duyệt: gộp giỏ lúc đăng nhập (cần gõ mật khẩu vào form).
- **Phát hiện có sẵn, chưa sửa:** mỗi tài khoản chỉ giữ một refresh token — đăng nhập ở máy khác làm máy
  trước bị đăng xuất sau ≤ 15 phút (bản demo dùng chung tài khoản sẽ gặp).

**Gộp mục 16 + 17 rồi mới merge vào `main` (25/09/2026).** Nhánh `test/merge-fix-groups-4-5` tách
từ `main`: merge `--no-ff` nhóm 4 (sạch) rồi nhóm 5 — xung đột ở đúng 2 chỗ: phần `require` đầu `server.js`
(giữ cả hai) và file này (giữ cả hai mục). `AuthService`, `CustomerService`, `LoginPage`, `CLAUDE.md` tự gộp;
đã đọc lại: thay đổi của cả hai nhóm còn đủ, đúng thứ tự (vd `updateCustomer` kiểm khoá tài khoản demo trước
rồi mới nhả số của hồ sơ đã xoá).
- Jest 338/338 (275 + 47 + 16), Vitest 61/61, build, `docs:build` khớp 1-1 114 route.
- Image Render (`docker/app.Dockerfile`) trên MySQL 8.4 bắt TLS + `sql_require_primary_key=ON`: chờ DB →
  migrate → chạy; `demo-reset.js` 28 s; bộ kiểm tra deploy 31/31 (lần này cả ca `X-Forwarded-For` tự đặt
  khi gọi thẳng không qua proxy); huỷ đơn POS hoàn kho (7 → 5 → 7); mở sân bằng số của hồ sơ vừa xoá 201;
  xoá hồ sơ khách demo (gắn tài khoản) 409; SSE có sự kiện `ping` ở giây 25.
- Cụm compose: lên sạch 0 restart, reset 27 s, 31/31 qua nginx, `ping` đi qua nginx.
- Đã dọn: container/volume/image test, DB tạm, file dump.
- **Test lại toàn bộ trước khi merge** (theo yêu cầu chủ dự án, cùng commit `657b196`):
  - Jest 338/338, Vitest 61/61, build, `docs:build` không lệch.
  - Image Render build lại không cache, chạy như trên Render (`PORT=10000`, `TRUST_PROXY_HOPS=1`, CA dạng
    base64) sau một proxy đóng vai load balancer của Render, trên MySQL 8.4 bắt TLS:
    - bộ kiểm tra deploy 31/31;
    - nhóm 5 15/15 (gồm job dọn đơn POS > 6 giờ và `ping` qua proxy ở giây 25).
  - `demo-reset.js` chạy như job GitHub Actions (`npm ci --omit=dev` trên Node 22):
    - lần đầu 23 s;
    - 5 cấu hình sai đều thoát mã 1, không đụng dữ liệu: sai `DEMO_RESET_CONFIRM`, thiếu `ALLOW_DEMO_SEED`,
      thiếu `DEMO_ADMIN_PASSWORD`, dùng `Admin@123`, dùng `Customer@123`;
    - reset thật khi app đang chạy: 24 s, dữ liệu test bị xoá, app phục vụ tiếp ngay.
  - Compose làm theo đúng `DeploymentGuide.md` §5: 31/31, `ping` qua nginx, sơ đồ sân còn sau `down`/`up`.
  - Trình duyệt (bản Render):
    - khối tài khoản demo hiện đúng;
    - cập nhật từ máy khác hiện trong 2 giây;
    - bấm đúp "Bắt đầu tính giờ" và bấm đúp món ở POS đều chỉ 1 request;
    - POS còn đơn sau F5, "Huỷ giỏ" hoàn kho;
    - tắt app 30 giây: hiện banner mất kết nối, không bị đăng xuất, tự nối lại và nhận cập nhật.
  - newman trọn bộ trên bản sao DB dev: 120 request, 334 assertion, 0 lỗi; log server sạch.
  - DB dev không đổi dòng nào.
- **`main` được fast-forward lên nhánh tích hợp** (như lần mục 14 + 15), rồi push.

---

## Đang làm

### 18. `feat/competition-service` — module mới, service độc lập (bước 1–3 đã merge vào `main` 28/09/2026)

- **Nội dung:** chấm trình, điểm trình, xếp hạng, xếp cặp, giải đấu, giao lưu.
- **Plan + kết quả:** `18-ke-hoach-cham-trinh-xep-cap.md`; thiết kế ở `services/competition-service/docs/`.
- **Tiến độ:** bước 1–3/4 xong 26/09/2026:
  - bước 1: khung service, người chơi, chấm trình, BXH trình độ, thuật toán xếp cặp;
  - bước 2: trận đấu, giải đấu 3 thể thức, chốt / huỷ chốt, BXH thành tích, thống kê, dữ liệu demo;
  - bước 3: buổi giao lưu (điểm danh, xếp sân trống, màn hình lớn, đóng buổi); sửa thuật toán xếp sân (bản bước 1
    để nhóm 4 người dính nhau khi các sân xong lệch giờ); gộp hồ sơ chuyển đủ trận / giải / BXH / giao lưu (bước 2 sót).
  - 224 test xanh trên MySQL 9.5 và MySQL 8.4 kiểu Aiven.
- **Sửa sau khi bấm thử bước 3** (27/09/2026, plan 18 mục 9): màn hình lớn báo "chuẩn bị vào sân" bằng chính thuật
  toán xếp sân; người vừa đến không chen trước người chờ lâu; chen hàng giảm 30%; seed demo tái lập được. 231 test xanh
  trên MySQL 9.5 và 8.4.
- **Merge:** chủ dự án seed lại DB dev, bấm thử trên bàn thử rồi duyệt "merge vào main đi" (28/09/2026). `main`
  fast-forward tới `4401d58`, chưa push — push là quyết định của chủ dự án.
- **Tiếp theo:** bước 4 (tích hợp app chính + giao diện) ở nhánh riêng `feat/competition-integration`.
- **App chính chưa bị sửa dòng nào** (chỉ thêm job CI).

### 19. `feat/competition-live-score` — bấm điểm trực tiếp, tỉ số lên màn hình TV ngay (đã merge vào `main` 03/10/2026)

- **Nội dung:**
  - bấm từng pha cầu trên điện thoại; tỉ số tính theo luật của trận (hết game, hết trận, đội giao + ô giao);
  - hoàn tác; không cộng trùng khi bấm đúp hay hai máy cùng bấm;
  - xác nhận đi chung đường với "Nhập tỉ số";
  - luồng SSE đẩy tỉ số lên TV ngay;
  - nhân viên và người chơi trong trận đều bấm được; người chơi chỉ tự xác nhận trận không tính điểm.
- **Plan + kết quả:** `19-ke-hoach-bam-diem-truc-tiep.md`; thiết kế ở `services/competition-service/docs/06` mục 1.5
  và 13, `02` mục 2.9.
- **Tiến độ:** xong 02/10/2026; chủ dự án bấm thử, duyệt "merge vô main đi" 03/10/2026 (cùng mục 20).
  - 259 test xanh trên MySQL 9.5 và MySQL 8.4 kiểu Aiven.
  - Image production + kịch bản HTTP 36 / 36.
  - Từ lúc chạm điểm tới lúc TV đổi số: khoảng 0.3–0.5 giây trên trình duyệt.
  - Test chịu tải bắt được và đã sửa một deadlock.
- **App chính chưa bị sửa dòng nào.** Giao diện thật thuộc bước 4.

### 20. `feat/competition-tournament-ops` — giải đấu tổ chức + vận hành được ngày thi đấu (đã merge vào `main` 03/10/2026)

- **Nhánh tách từ** `feat/competition-live-score` (cần màn hình bấm điểm của mục 19).
- **Nội dung:**
  - rà lại luồng giao lưu + giải đấu bằng API thật;
  - gọi ra sân không còn cho một người ở hai sân / hai trận một sân;
  - sân của giải, giờ dự kiến, "gọi trận kế tiếp";
  - điểm danh (bốc thăm tại sân / xử W.O. đội vắng), đổi đồng đội;
  - "không đánh tiếp được" = xử thua (trận giải);
  - chặn điểm danh một người ở hai buổi giao lưu;
  - bàn thử tổ chức được giải trọn vòng + TV giải.
- **Plan + kết quả:** `20-ke-hoach-van-hanh-giai-dau.md`; thiết kế ở `services/competition-service/docs/06` mục 4, 7.4, 14.
- **Tiến độ:** xong 03/10/2026; chủ dự án bấm thử ("tôi test oke hết rồi"), duyệt merge cùng ngày. main fast-forward `e47a00d` → `030513f` (8 commit của mục 19 + 20).
  - 285 test xanh trên MySQL 9.5 và MySQL 8.4 kiểu Aiven.
  - Seed tái lập được.
  - Bàn thử bấm thử trọn vòng trên trình duyệt.
- **App chính chưa bị sửa dòng nào.**

---

### 21. `feat/competition-bracket-view` — sơ đồ loại trực tiếp dạng hình (đã merge vào `main` 03/10/2026)

- **Yêu cầu:** hiển thị sơ đồ giải như hai ảnh mẫu — một chiều cho 8–16 đội, đối xứng hai nửa cho 16–32 đội.
- **Làm:** module `services/competition-service/docs/ui-prototype/bracket-view.js` (HTML + SVG), nhúng vào bàn thử: tab sơ đồ, hộp xem
  trước khoá sơ đồ (bấm hai ô đổi chỗ), màn hình TV của giải. Service không đổi. Giao diện giải đấu vẫn chưa vào repo
  (bước 4 của plan 18).
- **Plan + kết quả bấm thử:** `21-ke-hoach-so-do-dang-hinh.md`; thiết kế ở `services/competition-service/docs/07` mục 5.
- **Tiến độ:** xong 03/10/2026; chủ dự án duyệt "merge vào main đi" cùng ngày (main fast-forward `b7f4434` → `62cb891`). Chủ dự án đã push sau đó (`origin/main` = `5631d4b`).

---

### 22. `fix/render-proxy-hops-admin-hint` — số proxy của Render + dòng admin trên trang đăng nhập demo (đã merge vào `main` 05/10/2026)

- **Bối cảnh:** bản demo công khai đã lên Render 05/10/2026 (https://badminton-digital-demo.onrender.com, DB Aiven
  Singapore). Kiểm từ bên ngoài thấy server chỉ thấy IP nội bộ của Render → giới hạn đăng nhập bị mọi người xem dùng chung.
- **Đo trên Render thật:** `TRUST_PROXY_HOPS` 1 → IP `10.x` của Render, 2 → IP Cloudflare, 3 → đúng IP người xem và
  không giả được bằng `X-Forwarded-For`. Chủ dự án đã đặt 3 trong dashboard; nhánh này sửa `render.yaml` theo để lần
  đồng bộ Blueprint sau không đặt lại 1.
- **Dòng admin:** khối "Tài khoản thử nghiệm" ở bản demo hiện `admin@badminton.com / mật khẩu không công khai` (theo yêu
  cầu chủ dự án); máy dev vẫn in `Admin@123`; bundle demo không chứa `Admin@123`.
- **Kiểm thử:** Jest 338/338, Vitest 61/61, bundle demo/thường, trình duyệt laptop + điện thoại, bản demo thật 20/20.
  Chi tiết: `22-ke-hoach-proxy-render-va-dong-admin.md`.
- **Tiến độ:** chủ dự án duyệt "merge vào main đi" 05/10/2026 → main fast-forward `5631d4b` → `9da0c0a`, push; Render tự build lại từ `main`.

### 23. `feat/competition-integration` — bước 4 của plan 18: tích hợp app chính ↔ competition-service (cả ba phần (a)(b)(c) xong, đã merge vào `main` 06/10/2026)

- **Tiến độ:** chủ dự án duyệt "merge vô main đi" 06/10/2026 sau khi (a)(b)(c) xong → main fast-forward `379e634` → `f8f9204` (13 commit); chạy lại trên `main`: Jest backend 503/503, Vitest 238/238, `npm run build` xanh. Chưa push `main` (chờ chủ dự án). Việc còn lại của chủ dự án: tạo database thứ hai trên Aiven + đặt secret `COMPETITION_DB_NAME` (GitHub + Render) khi muốn bật thi đấu trên demo thật.
- **Chia ba phần**, mỗi phần một plan để duyệt:

  | Phần | Nội dung | Trạng thái |
  |---|---|---|
  | (a) | Cổng nối `/api/v1/competition/*` (token ES256, vai trò → scope) + sự kiện hai chiều (outbox `bd.customer.*`, webhook nhận `competition.*`) | **Xong 05/10/2026**: Jest backend 492/492, chạy thật 33 + 36 + 9 kiểm đạt (bắt và sửa 1 lỗi múi giờ ở dispatcher). Chờ chủ dự án duyệt merge, chưa push |
  | (b) | Hạ tầng: compose, `render.yaml`, `app.Dockerfile`, `demo-reset.yml`, CI, Postman, DeploymentGuide; kiểm RAM (< 512 MB) + DB thứ hai trên Aiven | **Xong 05/10/2026** (plan 24): giả lập Render 512 MB + Aiven TLS — đỉnh RAM 153 MiB, khởi động nguội 38 s (như khi không có thi đấu), reset hai DB, compose profile, newman 40/40, Jest backend 498/498. **Còn:** chủ dự án tạo database thứ hai trên Aiven (chưa kiểm được). Chủ dự án quyết: làm xong (a)(b)(c) rồi mới merge vào `main` (nhánh đã push) |
  | (c) | Giao diện `frontend/src/features/competition/` (tài liệu 07; sơ đồ dạng hình đã có module ở mục 21) + menu / route | **Xong 06/10/2026 (plan 25, c0–c6): giao diện thi đấu cho nhân viên / quản lý / khách, bấm thử trên Chrome thật từng slice + rà 75 lượt mở trang + tắt / bật service giữa chừng; Vitest 238/238, Jest 503/503. Nhánh `feat/competition-integration` đã push; chủ dự án duyệt merge (a)(b)(c) cùng lúc vào `main` 06/10/2026.** Chia 7 slice (c0 nền → c1 giải đấu → c2 bấm điểm + TV → c3 giao lưu → c4 người chơi → c5 khách → c6 hoàn thiện) |

- **Căn cứ:** kiểm tra deploy 05/10/2026 — service chạy độc lập đạt (Jest 23 suite / 285 test; image Docker production
  migrate + `/health/ready` xanh) nhưng app chính chưa có cổng nối, sự kiện khách, giao diện, cấu hình hạ tầng.
- **Plan + kết quả:** `23-ke-hoach-tich-hop-cong-noi-va-su-kien.md` (mục 8: theo dõi từng việc; mục 9: kết quả chạy thật).
- **Cách bật:** `npm run competition:keys` rồi chép hai khối trong file sinh ra vào `backend/.env` và `.env` của service; để trống `COMPETITION_*` = tắt (xem `backend/.env.example`).

### 24. `fix/demo-reset-slow-and-timeout` — job "Demo reset" mất ~19 phút (plan 26, phương án A — đã merge vào `main` 06/10/2026)

- **Căn cứ:** lần reset đầu có DB thi đấu (06/10/2026, run #14) chạy 18 m 39 s trên giới hạn `timeout-minutes: 30`. Đo cục bộ:
  5.408 câu lệnh MySQL nối tiếp → ×0,15 s độ trễ runner ↔ Aiven ≈ 15 phút (không phải khoá treo như nghi lúc đầu).
- **Đã làm (06/10/2026):** chủ dự án chọn phương án A — `timeout-minutes` 30 → 60 + sửa tài liệu "~30 giây"; Jest 503/503, Vitest 238/238, YAML chỉ khác một dòng. B / C (nhanh hơn) không làm. Chủ dự án duyệt "merge vào main đi" cùng ngày → main fast-forward `4c36f19` → `81c0c34`; chưa push. Chạy thật sau khi push. Chi tiết:
  `26-ke-hoach-reset-demo-cham.md`.

### 25. `feat/competition-public-hub` — trang công khai "Thi đấu": khách xem giải / buổi giao lưu + đăng ký online (plan 27, **xong p0–p5 07/10/2026, đã merge vào `main` 08/10/2026 (`cd51b2c`)**)

- **Yêu cầu (07/10/2026):** trang riêng cho portfolio, nằm trong cùng web app (`/thi-dau`), xem không cần đăng nhập, đăng ký cần tài khoản khách, tự động; giải đôi cặp cố định nhận cả hai người cùng lúc (đồng đội có thể chưa có tài khoản); đăng ký giải + buổi giao lưu + SSE; lệ phí chỉ hiển thị 200k/người.
- **Phát hiện khi đọc code:** hiện khách / người chưa đăng nhập không xem được giải hay buổi nào và đăng ký chỉ nhân viên làm được; buổi giao lưu chưa có đăng ký trước. Nên cần API công khai + tự đăng ký + `session_signups` ở service và luật cổng nối, không chỉ giao diện.
- **Chia 6 slice** p0–p5; chi tiết, giả định cần xác nhận: `27-ke-hoach-trang-cong-khai-thi-dau.md`.

### 26. `fix/hub-polish-and-customer-light-mode` — chỉnh nhỏ khu Thi đấu + giao diện sáng cho khung khách (**xong 09/10/2026, đã merge vào `main` cùng ngày (`1c7ef66`) và lên bản live**)

- **Yêu cầu (09/10/2026, kèm ảnh chụp bản live):** chữ banner Thi đấu màu trắng (đen khó đọc); header khu Thi đấu đang tô sáng "Trang chủ" và bấm không về trang chủ thật; Bảng xếp hạng và Giỏ hàng chỉ có chế độ tối; logo đổi mũi tên thành cây vợt (nút "lên đầu trang" ở trang chủ giữ mũi tên cũ).
- **Đã làm:** `BrandMark` dùng chung cho 8 chỗ logo; "Trang chủ" → `/` và không bao giờ sáng, "Giải đấu"/"Giao lưu" sáng theo đường dẫn; `/rankings` và `/players/:id` chuyển sang `PublicShell` (cổng `hub`, xem được khi chưa đăng nhập); cả họ `CustomerLayout` (cửa hàng, sản phẩm, giỏ, thanh toán, đơn mua, chi tiết đơn, lịch đặt, tài khoản và 4 trang "Tôi" của Thi đấu) thành cặp sáng/tối, bảng màu Kinetic đổi chỉ dưới `.kinetic-light`; nút đổi giao diện ở header khung khách (có trong menu ☰ trên điện thoại); bỏ `forceDark` của `CustomerShell`.
- **Kiểm chứng:** Vitest 311/311 (thêm `PublicShell.test.jsx` — chứng minh đỏ trên code nav cũ — và `BrandMark.test.jsx`), `vite build` sạch; chụp bằng Chrome ở 1440 và 390 px, hai giao diện: **chế độ tối không đổi một điểm ảnh nào dưới header** trên 12 trang cũ và 4 trang "Tôi" (so với ảnh chụp chính code trước đó chạy ở cổng khác), trang chủ không bị ảnh hưởng bởi giao diện (0,00%); bấm thật nút đổi giao diện, trạng thái giữ qua tải lại.
- **Chưa kiểm bằng mắt:** bảng lịch sử chơi trong Tài khoản (tài khoản seed chưa có buổi chơi nào).

### 27. `feat/header-thong-nhat` — header chung cho Trang chủ, Cửa hàng và Thi đấu (plan 28, **xong 10/10/2026, đã merge vào `main` (`d689c75`) và lên bản live**)

- **Yêu cầu (09/10/2026):** ba trang có ba header khác nhau nên logo và tên thương hiệu không đồng nhất. Làm lại từ đầu sau khi chủ dự án bỏ hướng cũ; chỉ làm header; xem bản mẫu bấm thử và chốt từng câu trước khi code. Chọn hướng b: một thanh chung, Trang chủ ▾ · Đặt sân · Cửa hàng ▾ · Thi đấu ▾.
- **Đã làm:** `components/site/` (`SiteHeader`, `siteNav.js` giữ toàn bộ dữ liệu menu, menu thả xuống khi rê chuột, ☰, thanh tab dưới 5 ô luôn hiện) và `components/brand/BrandLogo.jsx` (ô logo 44, chữ 24, thanh 96; bản sáng nền ô trắng). `HomePage` (kiểu đè lên ảnh, luôn tối), `CustomerLayout`, `PublicShell` đều dùng nó; bỏ nút Instant Book ở header, thêm Cửa hàng theo danh mục Vợt / Giày / Phụ kiện, Lịch sử thi đấu thay Trình độ + Giải của tôi.
- **Thêm theo yêu cầu trong lúc xem bản chạy:** trang `/dat-san` cơ bản (chủ dự án tự làm tiếp); thẻ "Trình độ của tôi" ở `/account` (chưa chấm → trang tự chấm, đã chấm → điểm Đơn / Đôi + liên kết `/my-rating`); nút lên đầu trang dùng chung; đổi trang khách thì cuộn về đầu; sửa lỗi header Cửa hàng không dính khi cuộn (`.kinetic-surface` đổi `overflow-x: hidden` thành `clip`).
- **Kiểm chứng:** Vitest 311 → 355; `vite build` sạch; Chrome thật: ô logo + chữ ở `/`, `/shop`, `/thi-dau`, `/rankings` × 7 bề rộng **28/28 khớp 0 px**; thân trang giống hệt từng điểm ảnh bên dưới header (1440 px, cả sáng / tối); luồng đặt sân thật trước / sau giống hệt; 46–47 phép kiểm tương tác mỗi trang (rê chuột, ▾, Esc, Enter, Tab, ☰, tab dưới), chạy lại trên địa chỉ live. Chi tiết từng bước và các chỉnh sau: `28-ke-hoach-header-thong-nhat.md` mục 12–15.
- **Chưa làm / chủ dự án đã biết:** trang `/my-rating` chỉ còn lối vào từ thẻ ở Tài khoản; tiêu đề trang đích của "Lịch sử thi đấu" vẫn là "Giải của tôi"; liên kết `?category=` của Cửa hàng chưa lọc theo địa chỉ; nhãn ô tab cuối là "Profile"; vài trang cũ (Tài khoản, Lịch đặt, Cửa hàng) còn trỏ `/#booking-widget` thay vì `/dat-san`; chưa thử trên điện thoại thật (chỉ mô phỏng 390 / 360 px trong Chrome).

### 28. `feat/trang-dat-san` — trang Đặt sân `/dat-san` làm lại: lưới sân × giờ + đặt thật (plan 29, **xong 14/10/2026, đã merge vào `main` cục bộ (`6d7b971`), chưa push**)

- **Yêu cầu (14/10/2026):** "làm lại trang đặt sân". Khung cơ bản cũ chỉ dẫn về ô đặt nhanh ở Trang chủ — một form "mù" (8 mốc giờ cố định, phải bấm kiểm tra mới biết còn trống). Làm đúng quy trình: plan → các câu quyết định → bản mẫu bấm thử (Artifact riêng tư, chủ dự án duyệt) → 6 bước, mỗi bước một commit có số đo thật. Chi tiết, kết quả từng bước và các chuyện không suôn sẻ: `29-ke-hoach-trang-dat-san.md` (mục 10–16).
- **Đã chốt:** lưới sân × giờ; chỉ trang `/dat-san` (ô đặt nhanh Trang chủ giữ nguyên); ô 60 phút, đặt trước tối đa 14 ngày, tối đa 3 giờ một lần; đặt xong chuyển tới `/my-bookings`; gộp nhánh cũ `fix/customer-booking-flow-round2` (chặn khung giờ đã qua, chỉ nhận đặt 05:00–23:00) thẳng vào nhánh này nên **hai bản vá đó lên `main` cùng lúc**; quy tắc 14 ngày ở server chỉ áp cho vai `customer`.
- **Đã làm:**
  - Backend: `GET /public/availability/day` (6 câu SQL cố định, không lộ dữ liệu khách, `no-store`; `utils/daySlots.js`, `PublicCatalogService.getDayAvailability`); khách chỉ đặt trước tối đa 14 ngày ở `POST /bookings`.
  - Frontend `pages/Booking/`: lưới 18 cột từ 1024 px, dưới đó từng sân một (4–6 cột); dải 14 ngày; chạm 1 giờ hoặc kéo thành khoảng; thanh tóm tắt; hộp xác nhận theo vai; khung chờ / lỗi mạng / hết giờ / không sân; tải lại ngầm mỗi 30 s; đặt thật; đăng nhập (cả đăng ký) giữa chừng rồi quay lại đúng lựa chọn; 409 và mất mạng.
- **Kiểm chứng:** Jest 627/627, Vitest 483/483, `vite build` sạch. Chrome thật: luồng đặt 30/30; nhiều loại người dùng 18/18 (khách đăng ký mới giữa luồng, chi nhánh Quận 7, biên 14 ngày / 3 giờ / liền kề, hai khách giành một khung, nhân viên và quản lý); lưới so với `/public/availability` 2520/2520 ô; **bản build thật phục vụ kiểu một container trên DB vừa chạy `demo-reset.js` (225 s)**: 30/30 luồng, 40/40 lần tải lạnh không trắng; server chạy đồng hồ lệch tới 22:31: trang tự vẽ "hết giờ"; hai tab cùng đặt một khung: chỉ một lịch; trợ năng (cây trợ năng + chỉ bàn phím) 14/14.
- **Lỗi thật tìm ra và đã sửa trong lúc làm:** lưới đầy đủ ở 768 px chỉ còn ô 24 px (nâng ngưỡng lưới gọn lên 1024 px); `<main>` của `CustomerLayout` (`relative z-10`) bị chân trang đè lên mọi phần tử `fixed` bên trong (dựng thanh tóm tắt và hộp xác nhận ra `document.body`); đổi chi nhánh bị kéo ngược về chi nhánh cũ; hộp xác nhận không khoá Tab và không trả tiêu điểm về nút đã mở.
- **Chưa giải thích / chưa kiểm:** một lần trang trắng ở dev server (0/50 lần tái hiện, 0/40 trên bản build) và ca "lựa chọn hết hạn bị bỏ" từng lỗi chập chờn hai lần rồi đạt; chưa kiểm trên điện thoại thật, Safari, Firefox, trình đọc màn hình thật, và bản Render thật (chỉ mô phỏng một tiến trình).
- **Chưa làm / chủ dự án đã biết:** header chung chưa có liên kết "Bỏ qua tới nội dung" (26 lần Tab tới lưới); lưới chỉ đi bằng Tab, chưa có phím mũi tên; `CustomerLayout` chưa sửa lỗi chân trang đè phần tử `fixed`, trang mới chỉ né bằng `Portal`.
- **Đợt 2 (cùng ngày, nhánh `docs/cap-nhat-trang-dat-san-va-han-14-ngay`, đã gộp vào `main` cục bộ cùng chuỗi ở `0ccc767`):**
  - Tài liệu API: collection Postman thêm request `Lưới sân × giờ cả ngày` (kèm test) và cập nhật mô tả `Tạo booking`, `Kiểm tra khung giờ trống`, `Danh sách sân`; `openapi.yaml` sinh lại (115 operation, khớp 1-1 115 route); `APIDesign.md` §5, §12.1, §13 (kèm sửa ví dụ `GET /bookings/availability` dùng sai tên tham số `date` và thiếu `reason`/`message`); `postman/README.md`.
  - **Lỗi do bước 1 để lại:** thêm route mới mà không thêm vào collection làm `npm run docs:build` thoát mã khác 0 ("collection và routes/ không khớp 1-1") từ lúc đó cho tới đợt này.
  - `CLAUDE.md` (lệnh `docs:build`, luật đặt sân và lưới theo ngày, trang Đặt sân).
  - Ô đặt nhanh Trang chủ báo sớm giới hạn 14 ngày (ô ngày có `max`, dòng nhắc, nút khoá, cùng câu chữ với server, dùng chung `lib/dayStrip.js`); Chrome thật 8/8. **Đã bị gỡ cùng với ô đặt nhanh ở mục 29.**
- **Ảnh hưởng khi push:** bản demo Render tự deploy khi `main` được đẩy — trang mới và hai bản vá giờ lên live cùng lúc; không có migration, không đổi DB.

### 29. `feat/chuyen-dat-san-sang-trang-dat-san` — mọi việc đặt sân chỉ còn ở `/dat-san` (plan 30, **xong 15/10/2026, đã merge vào `main` cục bộ (`0ccc767`), chưa push**)

- **Yêu cầu (15/10/2026):** "booking thì chuyển hết sang trang đặt sân đi". Hỏi bốn câu phạm vi, chủ dự án chọn đều theo gợi ý; chi tiết: `30-ke-hoach-chuyen-dat-san-sang-trang-dat-san.md`.
- **Đã làm:** ô "FAST BOOKING" ở hero Trang chủ thành thẻ dẫn sang `/dat-san` (giờ nhận đặt, giá từ, một nút); xoá lưới "Lịch trống" giả và mục menu cùng tên; ba thẻ sân, sơ đồ mặt bằng, ba "BOOK NOW" và "RESERVE COURT NOW" là liên kết thường tới `/dat-san` (không điền sẵn); `/shop`, `/account`, `/my-bookings` trỏ `/dat-san` thay vì `/#booking-widget`; xoá mã của ô cũ (hộp xác nhận, khôi phục `pending_booking`, ước giá, `utils/bookingSlots.js`, `wallClockPassed`, các hàm báo 14 ngày ở `dayStrip.js`, CSS `.cyber-slot`). `HomePage.jsx` 1255 → 611 dòng.
- **Kiểm chứng:** Vitest 465/465, Jest 627/627, `vite build` sạch; Chrome thật 20/20 (không còn form / lưới giả; bấm thật từng nút → `/dat-san`; sơ đồ và thẻ sân tĩnh; menu; neo cũ không hỏng; đổi chi nhánh rồi đặt; điện thoại 390; khách, trạng thái rỗng, nhân viên).
- **Cần biết:** bấm một sân ở Trang chủ không còn điền sẵn sân đó ở `/dat-san` (đã chọn "không deep-link"); liên kết cũ `/#booking-widget`, `/#availability` vẫn mở Trang chủ, chỉ không còn nhảy tới đâu.
- **Gộp:** nhánh này tách từ `docs/cap-nhat-trang-dat-san-va-han-14-ngay` nên cùng chuỗi với đợt 2 của mục 28 và mục 30; gộp một lần ở `0ccc767`. Không migration, không đổi API.

### 30. `feat/footer-thong-nhat` — footer chung cho khu khách, lấy footer `/thi-dau` làm chuẩn (plan 31, **xong 15/10/2026, đã merge vào `main` cục bộ (`0ccc767`), chưa push**)

- **Yêu cầu (15/10/2026):** "làm lại footer đi, lấy footer trang /thi-dau làm chuẩn". Hiện trạng: ba chân trang riêng, ba bản sao (Trang chủ cao 169 / 265 px, khung khách 109 / 196, Thi đấu 65 / 165 ở 1440 / 390 px; dòng "giải đấu & giao lưu của sân" chỉ đúng ở Thi đấu; "Đặt sân" ở `/thi-dau` trỏ `/my-bookings`). Hỏi hai câu (phạm vi, nội dung), chủ dự án chọn đều theo gợi ý; chi tiết: `31-ke-hoach-footer-thong-nhat.md`.
- **Đã làm:** `components/site/SiteFooter.jsx` (`SiteFooterView` thuần + bản nối `useCompetition`; `tone` 'auto' / 'dark', `clearBottomBar`); `siteTone.js` thêm `foot` / `footLink`; `buildSiteNav` trả thêm `footerLinks` (các mục chính của menu, Thi đấu ẩn khi dịch vụ tắt); Trang chủ, `CustomerLayout`, `PublicShell` bỏ `<footer>` riêng. Footer: "© 2026 Badminton Digital — Đặt sân, cửa hàng và giải đấu cầu lông." + 4 liên kết Trang chủ · Đặt sân (`/dat-san`) · Cửa hàng · Thi đấu; cùng `max-w-7xl` và lề với header; bỏ khối logo ⚡ và dòng "NIKE KINETIC EDITION".
- **Lỗi thật tìm ra khi kiểm:** thanh tóm tắt cố định của `/dat-san` trên điện thoại (cao 74–130 px, cách đáy 76 px, luôn hiện) đè lên chân trang ở cuối trang: 4/4 liên kết không bấm được (footer cũ không có liên kết nên chưa ai thấy). Sửa bằng `clearBottomBar` (`pb-56` dưới `lg`); đo lại ở 360 / 390 / 768 px khi đã chọn khung giờ: 4/4 bấm trúng.
- **Kiểm chứng:** Vitest 473/473 (thêm `SiteFooter.test.jsx` 7 ca, 1 ca `siteNav`), `vite build` sạch; Chrome thật 56/56 — 7 trang × 1440 / 390 px đúng một footer, cùng chữ và liên kết, không tràn ngang, bấm trúng cả 4 liên kết, thẳng hàng với logo header (0 px), chiều cao bằng nhau (65 px / 181 px, riêng `/dat-san` điện thoại 309 px có chủ đích); bản sáng và Trang chủ luôn tối; bấm thật từng liên kết; tắt thi đấu thì còn 3 liên kết; không lỗi JS. Một ca "nền trắng ở `/shop` bản sáng" đỏ một lần rồi đạt khi chạy lại và 6/6 khi chạy riêng — nghi do trình tự thao tác của kịch bản, không tái hiện được trên ứng dụng.
- **Cần biết:** "Bảng xếp hạng" không còn ở footer (vẫn có ở menu Thi đấu ▾); trên điện thoại 390 px nút lên đầu trang nổi nằm sát liên kết cuối (cách ~10 px, không đè). Chỉ đổi frontend: không migration, không đổi API.

### 31. `test/ke-hoach-kiem-thu-bao-mat` — kiểm thử bảo mật toàn hệ thống và xử lý phát hiện (kế hoạch 32–37, báo cáo 33; **xong 15/10/2026, nằm trên nhánh test, CHƯA merge vào `main`, chưa push**)

- **Yêu cầu:** "làm plan test toàn bộ system để check security cao nhất có thể"; sau đó từng bước duyệt kế hoạch 34–37 và "làm xong hết luôn". Quy tắc của đợt này: mọi nhánh sửa lỗi merge vào `test/ke-hoach-kiem-thu-bao-mat`, `main` chỉ nhận khi bạn nói đã xong cả đợt.
- **Kiểm thử (kế hoạch 32, báo cáo 33):** hàng trăm kiểm tra trên DB và server tạm riêng (ma trận 115 route × các vai trò, IDOR, chéo chi nhánh, tiền/race, rò dữ liệu, header, đầu vào, tải nhỏ, thư viện, secret, trivy/semgrep/gitleaks/ZAP trong Docker). Không có lỗi đỏ; 17 phát hiện (R1–R17).
- **Đã sửa:** R1 đổi mật khẩu thu hồi phiên (34) · R9+R10 header bảo mật + `no-store` (35) · R13 thư viện: `bcrypt` 6, `nodemailer` 10, `express` 4.22.3, `axios` 1.20, xoá `multer` (36) · R5/R6/R8/R11/R12 vá nhỏ, R2 chính sách mật khẩu, R3+R4 xoay refresh token + `token_version`, R15 khách tối đa 3 giờ, R14a ghim Actions theo SHA (37).
- **Chấp nhận có chủ đích:** R7 (đăng ký báo trùng SĐT/email), R14b/c/d (`$host` nginx, nginx chạy root trong image frontend, token SSE trong URL), `uuid`/`yamljs`/`react-router` 6.x (moderate, bản sửa là major hoặc phá vỡ).
- **Còn mở (chỉ liệt kê):** R16 `ci.yml` thiếu `permissions:`; R17 npm CLI trong image gốc `node:22-alpine` có 11 HIGH (không phải thư viện của ứng dụng).
- **Cần biết khi đưa lên máy/bản thật:** (1) có **một migration** `20261015100001-add-session-revocation-columns-to-users` (3 cột trên `users`) — DB dev của bạn chưa chạy, cần `npm run migrate`; Render tự migrate khi reset đêm; (2) chạy `npm ci` ở `backend/` và `frontend/` (đổi `bcrypt`, `nodemailer`, `axios`…); (3) phiên đang mở **không bị ảnh hưởng** khi deploy: refresh token cũ (chưa có `jti`) vẫn đổi được sang cặp xoay vòng ở lần refresh đầu, access token cũ không có `tv` vẫn dùng được tới lần thu hồi đầu tiên; (4) tên miền/CDN mới ở frontend phải thêm vào CSP.
- **Kiểm chứng:** `npm test` 837 test (1 case `competitionGateway` về giới hạn tần suất `/public/*` là flake thời gian đã biết: pass khi chạy riêng, cũng đỏ trên bản chưa sửa dưới cùng tải), `npm run test:security` 86 test, Vitest 493; mỗi nhóm có kiểm thật bằng backend tạm + Chrome headless 2 cỡ màn hình.

### 32. `chore/giai-doan-a-don-nen` — giai đoạn A: dọn nền sau review PM (kế hoạch 48, báo cáo review 47; **xong 18/11/2026; đã lên `main` và bản live 30/11/2026 cùng mục 34**)

- **Yêu cầu:** review dự án dưới góc nhìn PM (47), sau đó "bắt đầu giai đoạn A" — làm hết trên một nhánh rồi merge một lần. `main` được giữ nguyên ở nhánh `backup/main-truoc-giai-doan-a` và tag `backup-demo-2026-11-18` (đúng bản Render đang chạy).
- **R1 — test chập chờn:** `competitionGateway.test.js` — test gửi 330 request tuần tự vượt 5 s của Jest khi cả bộ chạy song song, vòng lặp chạy ngầm làm 3 test SSE đọc nhầm request lạc. Sửa: cho test đó 30 s, test SSE tìm request theo đường dẫn. Chỉ sửa test.
- **R2 — ESLint:** thêm cho `backend/` (flat config CommonJS) và `frontend/` (+ react-hooks, react-refresh), script `npm run lint`, hai bước lint trong `ci.yml`. Sửa mọi lỗi thật (biến/import không dùng); 21 cảnh báo `react-hooks/exhaustive-deps` ở frontend **cố ý giữ là cảnh báo** vì sửa là đổi hành vi. Không Prettier.
- **I4:** `ProjectProgress.md` Phase 6 → DONE và trỏ về tài liệu này.
- **Thêm sau khi chủ dự án duyệt:** dọn 67/69 nhánh local đã merge (2 nhánh còn lại đang bị worktree giữ, để nguyên); ESLint cho `services/competition-service` (0 lỗi; sửa 4 biến/import không dùng, `docs/` được bỏ qua vì là mẫu chạy trên trình duyệt) và bước lint trong job CI của service.
- **Kế hoạch 46 (k6 lưới ngày + thông báo):** đã chạy lại 4 lượt, 0 lỗi, đạt mọi ngưỡng; xem `46-ket-qua-k6-trang-dat-san.md` mục 8. Đã merge vào nhánh backup.
- **Vì sao không có 44 trong `main`:** kế hoạch 44 (thông báo cho nhân viên + nhật ký kiểm toán toàn hệ thống) **có tồn tại** nhưng chỉ nằm ở nhánh `feat/thong-bao-nhan-vien-va-audit` (commit `7a36f93`, 16/10/2026, trạng thái "chờ duyệt"); chưa được duyệt nên chưa làm và chưa merge. Số 45 trở đi đã được dùng cho việc khác.
- **Quy tắc merge (18/11/2026):** các nhánh sửa chỉ merge vào `backup/main-truoc-giai-doan-a`, **không** vào `main` cho đến khi chủ dự án nói đã fix hết.

### 33. Giai đoạn B — lõi kinh doanh (kế hoạch 50) + kế hoạch 44 (**xong 18/11/2026; đã merge vào backup, rồi lên `main` và bản live 30/11/2026 cùng mục 34**)

- **Yêu cầu:** chủ dự án duyệt làm B1 → B2 → B3 và cả kế hoạch 44; trang Cài đặt admin bị loại khỏi B1. Mỗi mục có bằng chứng "trước/sau" trong `49-…`, `50-…`, `51-…`, `52-…`, `53-…`.
- **B3 `feat/nhac-lich-email`** (báo cáo `51`): nhắc lịch trước giờ chơi (`notification_policy.reminderMinutes`, mặc định 120 phút), chuông trong app + email, chống nhắc đôi bằng `bookings.reminder_sent_at`.
- **B1 `feat/bo-alert-giao-dien`** (báo cáo `50-ket-qua-b1-bo-alert.md`): 40 `alert()` ở 14 trang → toast; luật ESLint cấm `alert()` (miễn trang Cài đặt). `confirm()`/`prompt()` còn 15 chỗ.
- **B2 `feat/phien-da-thiet-bi`** (báo cáo `52`): mỗi thiết bị một phiên (`user_sessions`), token mang `sid`, đăng xuất từng thiết bị; sửa lỗi R3 (đăng nhập thiết bị B làm A mất phiên).
- **44 `feat/thong-bao-nhan-vien-va-audit-v2`** (báo cáo `53`): `/audit` cho admin (IP, thiết bị, kết quả, sự kiện auth + setting, xuất CSV) và chuông/`/inbox` cho nhân sự.
- **Nhánh ghép thử `integ/giai-doan-b-tong-hop`**: gộp cả 4 (xung đột `server.js`, `authController.js` đã giải); backend 976/976, `test:security` 206/206 (DB thử), frontend 567/567, lint 0 lỗi, build OK.
- **Quy tắc merge:** vẫn chỉ vào `backup/main-truoc-giai-doan-a`, không vào `main`, không push.

### 34. Từ hoàn thiện giai đoạn B tới README: kế hoạch 55–72, giai đoạn C và D (**đã lên `main` `fe9761a` và bản live 30/11/2026**, kế hoạch 74)

Mỗi việc một nhánh, merge `--no-ff` vào `backup/main-truoc-giai-doan-a` sau khi bạn duyệt báo cáo. Ngày 30/11/2026 cả backup (`b07a422`) được đưa lên `main` bằng một commit merge. Chi tiết nằm ở từng báo cáo; dưới đây chỉ là mục lục.

- **55/56 — hoàn thiện giai đoạn B:**
  - danh sách thiết bị đăng nhập (`/account`, thu hồi từng thiết bị);
  - `confirm()`/`prompt()` → hộp xác nhận chung;
  - toast trên các trang đã bỏ `alert()`, email nhắc lịch qua SMTP thật, đo k6 cho phiên nhiều thiết bị (M3–M4).
- **57/58 — giai đoạn C (hướng portfolio):**
  - thanh toán VNPay sandbox cho đơn cửa hàng online (IPN là nơi duy nhất ghi nhận đã trả);
  - `npm run backup` / `restore`;
  - log JSON có `requestId`, Sentry tắt khi chưa cấu hình.
- **63 — lấp chỗ hở giai đoạn C:**
  - luôn hiện đủ cách trả, cổng tắt thì khoá nút và báo `PAYMENT_UNAVAILABLE`;
  - tài liệu `63-cho-cam-cong-thanh-toan.md`;
  - hoàn tiền qua cổng và MoMo hoãn.
- **59/60, 61 — giai đoạn D:**
  - lệ phí giải/buổi giao lưu và giữ chỗ 15 phút trong service thi đấu;
  - thu lệ phí phía app chính (`competition_fee_payments`);
  - lấp chỗ hở.
- **62 — màn hình Cài đặt chính sách** cho admin: giờ mở cửa và cao điểm, chính sách đặt sân, thông báo, giảm giá nhân viên. Có kiểm chéo khung giờ ở server.
- **64 — kiểm thử lại toàn hệ thống** trên `75b8d71`: 2.423 test đạt, ba phát hiện.
- **65 — sửa ba phát hiện đó:** sơ đồ mặt bằng cho quản lý, thư viện có lỗ hổng high (nay 0), hồ sơ người chơi công khai không còn gọi API bị 401.
- **66 — bỏ màn hình trắng khi chuyển trang:** `lazyPage`, vạch tiến trình, `v7_startTransition`.
- **67 — ba lỗi giao diện quản trị:** popup chọn ở `/audit`, tiêu đề "undefined" ở `/employees`, hộp "Huỷ hoá đơn" bị lệch ở `/history`.
- **68 — siết bảo mật:**
  - giới hạn đăng nhập sai theo tài khoản (20 lần / 30 phút);
  - giới hạn đổi mật khẩu;
  - ghim thuật toán JWT;
  - `ci.yml` khai `permissions` (đóng R16), JSON lỗi → 400, chặn đường dẫn chuyển hướng lạ (`safeInternalPath`).
- **69, 69b — kiểm thử trước khi lên host:**
  - lần 1 (nhánh `test/kiem-thu-truoc-khi-len-host`, chưa merge);
  - lần 2 trên `e38d16d`: "Lên host được".
- **70 — hướng portfolio:**
  - P1: tài khoản demo không bị khoá đăng nhập;
  - P2: E2E Playwright 6 luồng, CI chỉ cảnh báo;
  - P3: CI chạy tầng bảo mật và đo coverage.
- **71 — E1–E6, phát hiện từ E2E:**
  - E1: chi nhánh trên điện thoại;
  - E2: thiết bị;
  - E3: chốt đơn online;
  - E4: nhãn đăng nhập;
  - E5: test đặt sân giờ khuya;
  - E6: hỏi lịch trống với khung giờ sai.
- **72 — README cho người tuyển dụng:** ảnh, GIF, điểm nhấn kỹ thuật, tài khoản demo, bản tiếng Anh.
- **73 — khởi động nguội và DB Aiven:** mới là kế hoạch.
  - Aiven tắt và xoá MySQL miễn phí ngày **21/12/2026**.
  - Ngày 29/11 bạn chọn "chưa làm gì", nên rủi ro còn mở.
- **74 — đưa lên `main`:** xem [74-ket-qua-dua-len-main.md](74-ket-qua-dua-len-main.md).
  - Giả lập Rollback về `3b136ca` đạt.
  - CI 6/6 xanh.
  - Bản live chạy `fe9761a`.
  - Bạn đã kiểm phần có đăng nhập.
- **Quyết định đã chốt:** quầy vẫn mở sân cho khách vãng lai sau 23:00 (27/11/2026); giờ mở cửa chỉ áp cho lịch đặt.
- **Cần chốt tiếp:** từ nay merge vào `main` hay vẫn qua backup (quy tắc ngày 18/11 viết cho giai đoạn sửa, nay `main` đã bằng backup).

## Chưa làm — xem plan riêng từng phần

| Việc | File plan | Ưu tiên gốc |
|---|---|---|
| Dọn 3 hàm API mồ côi ở frontend (đã đính chính — không còn xoá bảng catalog, xem đầu file) | `01-ke-hoach-dead-code-cleanup.md` | Nhóm A — kế tiếp |
| 1 việc còn lại cần quyết định chính sách kinh doanh trước: onboarding `branch_manager` (mục 3 "hoàn tiền/void" đã xong ở mục 10; discount guardrail và tài khoản ngân hàng đã chốt, làm ở mục 14) | `05-backlog-nhom-b.md` | Nhóm B — cuối cùng, chưa lên plan chi tiết |
| Nhóm sửa 6 của đợt kiểm tra trước deploy 12/09/2026: backup/log (nhóm 1–5 đã merge — mục 13–17) | Chưa có | Trước khi vận hành thật |
| Thứ tự danh sách chờ **của cả buổi giao lưu lẫn giải đấu** vẫn dựa vào đồng hồ. Hai bảng có cùng một thiết kế: khoá sắp xếp là `(signed_up_at, id)` (`session_signups`) và `(registered_at, id)` (`tournament_entries`), mà `uq_signup_session_player` / `uq_entry_player` buộc người đăng ký lại dùng lại hàng cũ nên `id` của họ nhỏ hơn người đang chờ. Đã nâng cả hai cột lên `DATETIME(3)` (migration `20261008100001` và `20261009100001`) nên hai request HTTP gần như không trùng mốc nữa, **nhưng giả định "thứ tự id = thứ tự đăng ký" vẫn còn sai** — đã phải sửa hai lần vì mỗi lần chỉ lộ ở bảng CI vừa đỏ. Dứt điểm: thêm `queue_seq` tăng dần theo từng buổi / từng giải (`MAX+1` trong giao dịch đã khoá sẵn hàng cha), làm cho cả hai bảng một lượt | Chưa có plan riêng | Chủ dự án đã chọn hoãn (sau lần sửa thứ nhất) |
| Mỗi tài khoản chỉ giữ một refresh token: đăng nhập ở máy khác làm máy trước bị đăng xuất sau ≤ 15 phút — bản demo dùng chung tài khoản sẽ gặp. Sửa cần bảng refresh token riêng (migration); chờ chủ dự án quyết | `17-ke-hoach-loi-thao-tac-tai-quay.md` | Chờ quyết định |
| Các phát hiện `SEC-*` chưa thuộc nhóm sửa nào: `SEC-06`, `SEC-07`, `SEC-08`, `SEC-09`, `SEC-12`, `SEC-13`, `SEC-15`, `SEC-16` và phần còn lại của `SEC-14`; xác minh SĐT bằng OTP SMS cho đăng ký | `15-ke-hoach-chan-lo-du-lieu-khach.md` mục 5 (đề xuất gom thành đợt "phân quyền và chống lạm dụng") | Sau nhóm 6 |
| "Luồng tiền 2": quản lý xác nhận tay chuyển khoản / POS chuyển khoản bị đánh dấu `paid` ngay (`PAY-08`), báo cáo doanh thu cộng hoá đơn huỷ (`PAY-05`), void không đổi trạng thái đơn và không trả lượt voucher (`PAY-10`, `PAY-11`), sửa đơn sau khi phát QR (`PAY-12`), phần còn lại của `PAY-13`/`PAY-16`/`PAY-19`, giỏ POS hiện tổng khác số thực thu (`PAY-17`). Hai quầy giành lượt voucher cuối và deadlock checkout (`PAY-07`, `PAY-14`, `PAY-15`) để chung nhóm 6 | `14-ke-hoach-luong-tien.md` mục 5 | Sau nhóm 4 |

## Lỗi phát hiện qua kiểm thử hồi quy 21/08/2026 — đã ghi nhận, CHƯA sửa

Bộ kiểm thử hồi quy sau đợt chuẩn hoá múi giờ (~190 phép kiểm trên MySQL thật) soi ra
**8 lỗi có sẵn từ trước**. Nguyên nhân + cách khắc phục từng lỗi:
`09-loi-phat-hien-kiem-thu-hoi-quy.md`.

Hai lỗi đụng tiền và dữ liệu, nên xử lý trước:

- 🔴 **Giờ cao điểm đọc sai khoá cấu hình** — `SettingService.getPeakHours()` đọc khoá
  `pricing` trong khi seeder ghi vào `operating_hours`, nên luôn rơi về mặc định 17–22.
  Cấu hình `peak_end = 21:00` bị bỏ qua ⇒ khách bị tính giá cao điểm thừa 1 tiếng mỗi ngày.
- 🔴 **Đặt lịch so sánh giờ bằng chuỗi** — `BookingService` dùng `startTime >= endTime` trên
  chuỗi, nên `9:00 → 10:00` bị từ chối oan còn `10:00 → 9:00` lại được lưu vào DB và lọt
  cả kiểm tra trùng lịch.

Sáu lỗi còn lại (cắt ngày theo giờ máy chủ ở 5 chỗ, `/reports/revenue` bỏ qua `from`/`to`,
báo cáo sai ngày ở vùng có DST, `compareBranches` gộp một múi giờ, checkout đồng thời trả
500, mã giảm giá "đến hết hôm nay" chết từ 7h sáng) — xem chi tiết trong file trên.

## Cố ý bỏ qua / đã hoãn — không tự ý làm lại nếu chưa hỏi lại chủ dự án

- ~~Bảo mật webhook thanh toán (secret, chống giả mạo)~~ — không còn hoãn: đã làm
  ở mục 14 (secret bắt buộc, kiểm số tiền, chặn mã giao dịch dùng lại). Chỉ còn để
  sau định dạng riêng (chữ ký, tên trường) của một dịch vụ báo có cụ thể, khi đã
  chọn dịch vụ.
- Refresh token hỗ trợ nhiều phiên đăng nhập cùng lúc (sửa được lỗi bị đăng
  xuất khi đăng nhập nơi thứ 2) — chủ dự án đã xem bằng chứng test thật và
  chủ động chọn "thôi không cần đâu" (xem `../01-audit/SessionRefreshIssue.md`).
- Thuế/VAT trên hoá đơn — hoãn, chưa cần.
- Backfill dữ liệu `invoice_lines` cho hoá đơn cũ — chủ động chọn không làm.
- UI xem/in hoá đơn chi tiết ở frontend — hoãn, làm sau khi có báo cáo dùng
  tới dữ liệu này.

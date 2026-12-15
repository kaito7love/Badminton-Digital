# 80 — Kết quả sửa nhóm P1 UX/UI (5 đợt)

Ngày: 2026-12-15 · Nhánh: `ke-hoach-80-sua-p1-uxui`, tách từ `ke-hoach-79-sua-p0-uxui` @ `dcdb37a`. **Chưa gộp, chưa đẩy.**
Nhánh 79 phải gộp trước. Chỉ gộp vào `backup/main-truoc-giai-doan-a`.

Nguồn:
- Kế hoạch: [80-ke-hoach-sua-p1-uxui.md](80-ke-hoach-sua-p1-uxui.md).
- Chủ dự án chọn phương án (a) cho cả 4 câu hỏi; thứ tự làm 2 → 1 → 3 → 4 → 5.

**Không đổi backend hay API.** Mọi số liệu mới (tồn kho bán lẻ, doanh thu theo khoảng ngày) đều đọc qua các API và tham số đã có sẵn.

## Commit

| Commit | Đợt | Nội dung |
|---|---|---|
| `6ebaced` | — | Kế hoạch 80 |
| `8aec95e` | 2 | Trang 404, tiêu đề tab theo trang, favicon, lỗi đúng nguyên nhân và nút "Thử lại", ghi quyết định vào kế hoạch |
| `984cb8a` | 1 | Menu quản trị gọn, icon SVG riêng từng mục, "Bỏ qua tới nội dung" |
| `1cff7c7` | 3 | Bán lẻ có ô tìm và số tồn kho; thẻ sân gọn với menu "⋯"; thêm nhiều món một lần |
| `42fb2ed` | 4 | Biểu đồ doanh thu dạng cột đủ từng ngày; số nào cũng ghi kỳ |
| `acbb509` | 5 | Một hệ thiết kế cho đăng nhập và thi đấu, bỏ emoji ở nút, thống nhất tiền / chính tả / chữ viết tắt tên |
| `c592050` | sau đo | Vùng chạm 44 px ở header, chân trang và trang đăng nhập; nhãn cho ô lọc |

Kiểm tra trước mỗi commit:
- Vitest: **861/861** (74 file; trước kế hoạch 80 là 798). `npm run build` qua.
- ESLint không có lỗi. Còn 18 cảnh báo `exhaustive-deps`, đúng bằng số có sẵn trước khi sửa: đã so bằng cách stash.

---

## Đợt 2 — 404, tiêu đề tab, favicon, lỗi

- **Trang 404**: `routes/NotFoundRoute.jsx` và `pages/NotFound/NotFoundPage.jsx`.
  - Khách thấy trang 404 trong khung khách, có nút "Về trang chủ" và "Đặt sân".
  - Nhân viên đã đăng nhập thấy 404 ngay trong khung quản trị, vẫn còn menu, có nút "Về bàn làm việc".
  - `SidebarLayout` nhận thêm `children` để vẽ trang 404 trong khung quản trị. (ảnh 05, 06)
- **Tiêu đề tab**: `routes/pageTitles.js` là bảng 55 đường dẫn → tiêu đề; `DocumentTitle` đặt tiêu đề mỗi lần đổi trang.
  - Trang sản phẩm, giải đấu và buổi giao lưu đặt tên riêng qua `usePageTitle`.
  - Test đọc mọi `path=` trong `AppRoutes.jsx` và `features/competition/routes.jsx`, nên thêm trang mới mà quên tiêu đề thì test đỏ.
- **Favicon**: `public/favicon.svg` vẽ từ logo, kèm `meta description`. Tiêu đề mặc định bỏ chữ "Premium".
- **Thi đấu khi mất mạng**: `lib/featureStatus.js` tách ba trạng thái.
  - Đang hỏi.
  - Không hỏi được: báo **"Không kết nối được máy chủ"** kèm nút "Thử lại", menu "Thi đấu" vẫn hiện.
  - Server trả lời là tắt: báo "chưa được bật".
  - Khi trình duyệt có mạng lại (sự kiện `online`), trang tự hỏi lại. (ảnh 07)
- **`/dat-san`**: khi lỗi, ô chi nhánh không còn kẹt ở "Đang tải…" mà báo lỗi kèm nút "Thử lại". Trang tự thử lại một lần khi lưới giờ tải được, không lặp vô hạn.
- **Cửa hàng**: thêm nút "Thử lại" ở khung lỗi. (ảnh 08)
- **Đăng nhập, đăng ký, quên và đặt lại mật khẩu**: khung lỗi có `role="alert"`.
- **Bật cờ `v7_relativeSplatPath`**: route `*` duy nhất chỉ dùng link tuyệt đối, nên không ảnh hưởng gì. Cảnh báo trên console không còn.

## Đợt 1 — Khung quản trị

- **Icon**: `components/icons/index.jsx` gồm 48 icon SVG tự vẽ, nét 2 px, dùng `currentColor`, `aria-hidden`. Không thêm thư viện. Đã xoá `layouts/icons.jsx` (emoji).
- **`layouts/adminNav.js`** là phần thuần, có 10 test:
  - mỗi mục một icon riêng, có test chặn icon trùng;
  - nhãn viết hoa chữ đầu theo tiếng Việt ("Quản lý sân");
  - lọc mục theo vai;
  - thanh dưới điện thoại chọn sẵn theo vai: admin và quản lý thấy Tổng quan · Sân · Đặt sân · Bán lẻ · Thêm; nhân viên thấy Sân · Đặt sân · Bán lẻ · Khách hàng · Thêm;
  - nhóm thu gọn được.
- **Mục menu** cao **44 px** (trước 72 px).
  - Nhãn nhóm 12 px, tương phản 4,76 ở nền sáng (trước 2,54) và 7,87 ở nền tối.
  - Chân menu gom thành một hàng: "Trang của khách" và nút đăng xuất. (ảnh 01)
- **Khác với kế hoạch**: mục tiêu "mở hết 20 mục vẫn không phải cuộn ở 1366×768" là **không làm được** với mục cao 44 px, vì 20 × 44 = 880 px, cao hơn cả màn hình.
  - Mình dùng phương án dự phòng đã ghi trong kế hoạch: lần đầu vào, nhóm "Thi đấu" và "Quản lý" mặc định thu gọn.
  - Nhóm chứa trang đang mở luôn tự mở. Trạng thái thu gọn được nhớ theo trình duyệt.
  - Kết quả đo: menu admin ở trạng thái mặc định không phải cuộn.
- **"Bỏ qua tới nội dung"**: là phím Tab đầu tiên ở khung quản trị, header khách (Trang chủ, cửa hàng, khung khách) và `/thi-dau`. Bấm Enter thì focus chuyển vào `<main id="noi-dung">`. (ảnh 02)
- **Tiêu đề và đầu trang**:
  - Logo quản trị không còn là `<h1>`, mỗi trang còn đúng một `h1`.
  - Bỏ dòng chữ tiếng Anh nhỏ ở đầu 9 trang ("Live System Dashboard", "Realtime Court Matrix", "Court Floor Plan Editor", "Reports & Analytics"…) và thẻ trang trí "⚡ Badminton Digital Core".
  - Tiêu đề trang viết hoa chữ đầu, cỡ 24 px.
  - "Xem Trang Chủ Landing" đổi thành "Trang của khách".
- **Ngăn "Thêm" trên điện thoại**: là `role="dialog"`, Esc đóng được, mở ra thì focus vào nút "Đóng menu". (ảnh 03, 04)
- **Lỗi 403 `GET /branches`** khi nhân viên mở trang: **không tái hiện được**.
  - Đã thử mở thẳng 7 trang bằng token nhân viên và thử đăng nhập bằng form; không có phản hồi 4xx nào.
  - `BranchContext` đã chặn lời gọi này với vai không phải admin. Mình không sửa gì thêm.

## Đợt 3 — Bán lẻ và quản lý sân

- **Bán lẻ** (`PosTab` và `posView.js`, có 8 test). (ảnh 09)
  - Ô tìm không phân biệt dấu ("vot" ra "Vợt"), tìm theo tên, SKU, cỡ, màu. Phím `/` đưa con trỏ vào ô tìm; Esc xoá ô tìm.
  - Mỗi nút biến thể ghi "Còn N", dưới ngưỡng thì tô vàng, hết hàng thì nút bị khoá.
    - Số tồn đọc từ API `/inventory/product-stock-levels` có sẵn, đọc lại sau mỗi lần thêm, bỏ, huỷ giỏ hay thanh toán.
    - Backend vẫn chặn bán quá tồn như trước.
  - Giá ghi "35.000đ · Thêm" thay cho "+ 35.000đ". Nút bỏ dòng trong giỏ có tên. Nút thanh toán ghi luôn số tiền.
- **Quản lý sân** (`courtCard.js` có test, `CourtActionsMenu.jsx`).
  - Sửa, chuyển bảo trì, ngưng khai thác và xoá sân gom vào một nút "⋯" 44 px.
    - Menu dùng được bằng phím mũi tên; Esc đóng và trả focus về nút.
    - "Xoá sân" nằm cuối, màu đỏ, có đường kẻ ngăn cách, và vẫn hỏi xác nhận. (ảnh 12)
  - Thẻ gọn hơn: laptop 4 cột, điện thoại 2 cột.
    - Sân đang chơi rộng 2 cột vì có đồng hồ, tạm tính và danh sách món.
    - Thẻ sân trống không còn bị kéo cao theo thẻ đang chơi.
    - Mọi nút trên thẻ ≥ 44 px. (ảnh 10, 11)
  - **"Thêm nước / cầu" chọn được nhiều món một lần**.
    - Giao diện gửi lần lượt từng món, API không đổi.
    - Món nào lỗi thì báo rõ, hộp thoại vẫn mở và các món đã thêm được bỏ khỏi lựa chọn để không thêm trùng. (ảnh 13)
  - Sửa cảnh báo React trùng key khi cùng một món được gọi hai lần.
- **Phát hiện một lỗi có từ trước ở backend, chưa sửa vì cần bạn cho phép**:
  - Khi một món được gọi hai lần, phiên chơi có **hai dòng** cho món đó.
  - `AccessoryService.returnSessionExtra` chỉ tìm **một** dòng (`findOne`), nên trả đồ không thể vượt số lượng của dòng đầu tiên. Ví dụ: gọi 2 lần × 1 chai thì chỉ trả được 1 chai.
  - Hộp "Trả đồ dư" cũng hiện hai dòng dùng chung một bộ đếm.
  - Cách sửa đúng là gộp dòng khi thêm, hoặc trả lần lượt qua các dòng ở backend.

## Đợt 4 — Dashboard và báo cáo

- **`utils/revenueSeries.js`** (10 test):
  - đủ 7 ngày hoặc 7 tháng liên tiếp tính theo giờ chi nhánh, kỳ không có doanh thu là cột 0;
  - nhãn ngày "T3 15/12", trục Y "1,5 tr";
  - nhãn kỳ: "7 ngày gần nhất · 09/12–15/12/2026", "Từ trước tới nay · 08/12–15/12/2026".
- **Dashboard và Báo cáo dùng biểu đồ cột** thay cho đường cong trơn.
  - Dashboard chỉ lấy đúng 7 ngày cần vẽ, qua tham số `from`/`to` mà API đã có.
  - Tooltip ở báo cáo ghi số giao dịch. (ảnh 14, 15)
- **Nhãn "Tỷ lệ lấp đầy"** đổi thành **"Sân đang tính giờ 1/4"**, kèm dòng "25% sân đang khai thác · chưa gồm sân dùng cho giải/giao lưu". Không đổi backend.
- **Thẻ số nào cũng ghi kỳ**: "Doanh thu hôm nay (T3 15/12)", "Tổng doanh thu · Từ trước tới nay · …".
- Trên điện thoại, thẻ số xếp 2 cột (trước là 1 cột chiếm cả màn hình). (ảnh 16)
- **Trên điện thoại**: biểu đồ vẫn đủ 7 cột, nhưng thư viện tự bỏ bớt nhãn ngày ở trục dưới cho khỏi chồng chữ. Chạm vào cột vẫn xem được ngày.

## Đợt 5 — Một hệ thiết kế, emoji, chữ

- **5a — Kinetic cho phía khách**:
  - Bốn trang đăng nhập, đăng ký, quên và đặt lại mật khẩu dùng `pages/Login/AuthShell.jsx`, nằm trong `CustomerLayout`. Trang có header và chân trang chung, sáng/tối theo app, dùng thẻ, ô nhập và nút chính của Kinetic. (ảnh 17, 18)
  - Khung "Tài khoản dùng thử" có bản sáng.
  - `/thi-dau` dùng nền Kinetic và cùng `max-w-7xl` với header: lề nội dung 67 px, thẳng logo (trước là 123 px). (ảnh 19, 20)
- **5b — Bộ thành phần chung cho quản trị**: `Button` / `BUTTON_CLASS` (chính, phụ, nguy hiểm; cao ≥ 44 px) và `PageHeader` trong `UIComponents`.
  - Nút "+ Thêm …" ở 7 trang có cùng màu, cùng bo góc, cùng cỡ.
  - `PageHeader` mới dùng ở 5 trang: Tổng quan, Báo cáo, Nhân viên, Dịch vụ & kho, Bán lẻ.
  - Các trang còn lại giữ khối tiêu đề riêng nhưng đã cùng cỡ chữ và cùng lớp `h1` từ đợt 1.
- **5c — Emoji và chữ**:
  - Không còn emoji trong nút, `aria-label`, thanh tab dưới của khách, tab trang Lịch sử, thẻ khu Thi đấu, trang kết quả VNPay hay danh sách món trên thẻ sân.
  - **Một ngoại lệ có ghi lý do**: hình minh hoạ sản phẩm khi chưa có ảnh (`utils/shop.js`), vì đây là nội dung, không phải nút.
  - Tiền chỉ còn một kiểu `60.000đ`: bỏ 12 hàm định dạng riêng, bỏ `₫` và kiểu `" đ"` tách rời.
    - Ngoại lệ: ô giá trong lưới đặt sân vẫn ghi "60k" vì ô quá hẹp.
  - Chính tả thống nhất "Huỷ / Xoá / Hoá" (32 chỗ).
  - `utils/initials.js` dùng chung: header và trang tài khoản cùng ra "NK" (trước là "NK" và "VK").
  - `uiText.test.js` quét mã nguồn để các lỗi trên không quay lại: emoji trong nút, `aria-label` hay dữ liệu menu; hàm định dạng tiền riêng; `₫`; chính tả cũ.
- **Chưa làm hết theo kế hoạch**: chưa rà toàn bộ cách viết ngày ở mọi trang. Mới sửa ở các trang đã đụng tới (dashboard, báo cáo). Các bảng khác có thể vẫn còn kiểu `15/12/2026`.

## Thêm sau khi chủ dự án xem bản chạy thử — khung xương lúc đang tải

Chủ dự án yêu cầu: "làm skeleton đi, lúc đang loading". Trước đây gần như mọi trang đều hiện **một dòng chữ "⏳ Đang tải…"**
giữa khoảng trống. Nhiều trang còn ẩn luôn tiêu đề trong lúc chờ, nên khi dữ liệu về thì trang nhảy.

- **`components/skeleton/Skeleton.jsx`** (13 test):
  - `Bone` là một khối xám nhấp nháy nhẹ; máy bật "giảm chuyển động" thì không nhấp nháy.
  - `SkeletonRegion` có `role="status"` và `aria-busy`, kèm đúng một câu ẩn "Đang tải …" cho trình đọc màn hình; các khối xương đều `aria-hidden`.
  - Các mẫu dựng sẵn: đầu trang, thẻ số, lưới thẻ (có hoặc không có ảnh), bảng, hàng trong bảng, danh sách, biểu đồ cột, biểu mẫu, cả màn hình.
  - `AdminPageSkeleton` có 8 kiểu theo bố cục từng trang: dashboard, cards, table, list, form, report, pos, block.
- **Đã gắn ở**:
  - Khung chung: tải trang lần đầu, kiểm tra đăng nhập (`ProtectedRoute`), chuyển trang trong khu quản trị.
  - 16 màn quản trị: Tổng quan, Sân, Đặt sân, Khách hàng, Nhân viên, Cài đặt, Sơ đồ, các tab Dịch vụ & kho, các tab Bán lẻ, Báo cáo.
  - Nhật ký hệ thống (hàng xương ngay trong bảng), Thông báo nội bộ.
  - Phía khách: Lịch của tôi, Thông báo, Đơn hàng, Chi tiết đơn, Cửa hàng, Chi tiết sản phẩm, Tài khoản (lịch sử và thiết bị), Thanh toán, danh sách sân ở Trang chủ (bản luôn tối).
  - Ô giờ trống trong biểu mẫu tạo lịch; tiền tạm tính lúc đóng sân.
  - Khu thi đấu: `Spinner` dùng chung (khoảng 40 chỗ gọi) nay vẽ khung xương. Danh sách giải và buổi giao lưu dạng lưới thẻ; người chơi và xếp hạng dạng bảng.
- **Có test chặn** dòng "⏳/⚡ Đang tải" quay lại. Chữ trong nút ("Đang kiểm tra…") và trong ô chọn vẫn giữ, vì đó là trạng thái của nút.
- **Thử thật**: script chặn và làm chậm mọi lời gọi `/api/v1` 2,5 giây, rồi chuyển trang ngay trong app như khi bấm menu. Chạy 18 trang với vai admin, khách và khách chưa đăng nhập, trên laptop (tối) và điện thoại (sáng): **36/36 qua**.
  - Lúc chờ, mỗi trang có khung xương đúng nhãn; khi dữ liệu về thì khung xương biến mất.
  - Không tràn ngang, console 0 lỗi. (ảnh 21–24)
- **Còn lại**: trên điện thoại ở cửa hàng, khung xương nằm dưới nếp gấp vì khung lọc chiếm hết màn đầu (lỗi P2 đã ghi ở báo cáo 78).

## Thử thật (Chrome không giao diện, môi trường :5078 / :5178 / :5278, DB `bd_ux78_test`)

Mỗi đợt có một script bấm thật, chạy trên laptop 1366×768 và điện thoại 390×844, cả giao diện sáng lẫn tối, với các vai khách, nhân viên và admin. Tất cả đều qua:

| Đợt | Bước qua | Thử những gì |
|---|---|---|
| 2 | 40/40 | 404 của khách và nhân viên; tiêu đề tab của 11 trang; favicon. Chặn mạng tới `competition/status`, `public/branches`, `public/products` rồi mở lại và bấm "Thử lại". Lỗi đăng nhập có `role=alert`. Không còn cảnh báo Router |
| 1 | 31/31 | Menu không phải cuộn, mục cao 44 px, tương phản nhãn nhóm. Tab đầu tiên, Enter. Thu gọn nhóm rồi tải lại trang; nhóm của trang đang mở tự mở. Đầu 8 trang không còn chữ tiếng Anh. Rail thu gọn. Thanh dưới theo vai, Esc đóng ngăn "Thêm" |
| 3 | 28/28 | Tìm không dấu, phím `/`; thêm vào giỏ thì tồn giảm 1, huỷ giỏ thì tồn về như cũ. Thẻ sân 2 cột, mọi nút ≥ 44 px. Menu "⋯" dùng bằng phím; xoá vẫn hỏi xác nhận; thêm 2 món một lần |
| 4 | 15/15 | 7 cột, không còn đường cong, nhãn kỳ, đổi sang xem theo tháng ra 7 tháng liên tiếp |
| 5 | 28/28 | 4 trang đăng nhập trong khung chung; đăng nhập bằng form vẫn vào `/courts`. `/thi-dau` thẳng lề với logo. Header không còn emoji. Chữ viết tắt tên giống nhau. Nút "+ Thêm" cùng kiểu. Không còn "Hủy/Xóa/₫" |

Console: **0 lỗi** ở mọi lượt cuối. Dữ liệu thử để lại trong `bd_ux78_test`:
- các món đã gọi trên sân 1 ("Khách Thử Vượt Mức");
- các giỏ bán lẻ thử đã được huỷ hết qua API, kho đã trả về.

### Đo lại bằng bộ đo của báo cáo 78 (cùng script, cùng danh sách trang)

| Vai (số trang) | Chỉ số | Trước 79 | Sau 79 | Sau 80 |
|---|---|---|---|---|
| Khách (36) | Vùng chạm < 44 px | 296 | 296 | **146** |
| | Chữ thiếu tương phản | 63 | 63 | **25** |
| | Nút/ô không có tên | 6 | 6 | **0** |
| | Lỗi console | 37 | 36 | **0** |
| | Số tiêu đề tab khác nhau | 1 | 1 | **13** |
| Nhân viên (18) | Vùng chạm < 44 px | 151 | 183 | **79** |
| | Chữ thiếu tương phản | 244 | 232 | **44** |
| | Chữ < 12 px | 174 | 182 | **88** |
| | Trang có 2 `h1` | 18 | 18 | **0** |
| | Lỗi console | 18 | 18 | **0** |
| Admin (22 trang chung với báo cáo 78) | Vùng chạm < 44 px | 90 | — | 91 |
| | Chữ thiếu tương phản | 354 | — | **210** |
| | Trang có 2 `h1` / lỗi console | 22 / 22 | — | **0 / 0** |

Hai chỗ chưa tốt lên:
- **Vùng chạm nhỏ ở admin gần như không đổi** (90 → 91). Phần lớn nằm trong bảng dữ liệu (nút trong dòng của Khách hàng, Nhân viên, Nhà cung cấp…), các trang mà kế hoạch 80 không đụng tới.
- **Chữ nhỏ hơn 12 px phía khách vẫn là 478**, nằm ở cửa hàng, thi đấu và lưới đặt sân.

## Điểm ước lượng sau kế hoạch 80 (tự chấm, cùng thang báo cáo 78)

| Khu | Sau 79 | Sau 80 |
|---|---|---|
| Khung quản trị & điều hướng | 4 | 7 |
| Nhất quán thiết kế | 4 | 6 |
| Trạng thái lỗi / rỗng | 5 | 7 |
| Dashboard & báo cáo | 5 | 6,5 |
| Khả năng tiếp cận | 5 | 6,5 |
| Vận hành tại quầy | 6,5 | 7 |
| Đăng nhập / đăng ký | 6 | 7 |
| Thi đấu công khai | 7 | 7,5 |
| **Tổng** | **5,5** | **≈ 6,5** |

## Việc còn lại (đề xuất, chưa làm)

1. **Backend, cần bạn cho phép**: trả đồ khi một món nằm ở nhiều dòng (xem đợt 3).
2. **Backend, cần bạn cho phép**: tham số tìm SĐT trên mọi ngày cho `GET /bookings`; tỷ lệ lấp đầy có tính cả sân thi đấu.
3. **Vùng chạm trong các bảng quản trị**: nút trong dòng của bảng Khách hàng, Nhân viên, Nhà cung cấp, Kho cao dưới 44 px.
4. **Chữ < 12 px** ở cửa hàng, thi đấu và lưới đặt sân; rà ngày ở các bảng còn lại.
5. **`PageHeader`** cho các trang quản trị còn lại; **icon SVG** cho các nút còn dùng ký tự ("↻", "▾"…).

## Bổ sung theo yêu cầu: xoá khách hàng / nhân viên (2026-12-15)

Chủ dự án yêu cầu ba việc, làm lần lượt:
1. **Không xoá người dùng trên giao diện** (`f7ebf5a`). Trang Khách hàng bỏ nút "Xoá" và bỏ hàm `deleteCustomer` ở frontend. API `DELETE /customers/:id` vẫn còn ở backend, chưa đụng tới.
2. **Nhân viên thì "Cho nghỉ việc"** (`29f99fb`). Bên dưới vẫn là `DELETE /employees/:id` có sẵn, nhưng đây là xoá mềm: `Employee`/`User` paranoid, chỉ ghi `deleted_at`. Hoá đơn, nhật ký và ca làm cũ vẫn giữ. Tài khoản không đăng nhập được nữa.
3. **Trang xem nhân viên đã nghỉ + cho đi làm lại** (commit này). Đây là **thay đổi backend, làm theo yêu cầu trực tiếp của chủ dự án**:
   - `GET /employees/retired`: danh sách người đã nghỉ, người nghỉ gần nhất đứng trước, cùng phạm vi chi nhánh như `GET /employees`.
   - `POST /employees/:id/restore`: gỡ `deleted_at` ở cả hồ sơ lẫn tài khoản. Mật khẩu giữ nguyên. `token_version` tăng và phiên cũ bị xoá, nên token cấp trước lúc nghỉ không dùng lại được. Có ghi nhật ký `employee.restored`.
   - Quyền giống hệt "cho nghỉ việc": `assertCanManage(..., 'restore')`. Quản lý chi nhánh chỉ khôi phục được `employee` thuộc chi nhánh mình.
   - Khi cho nghỉ việc, mọi phiên thiết bị bị xoá ngay.
   - Tạo nhân viên mới bằng email hoặc SĐT của người đã nghỉ trả **409**, kèm lời nhắc mở tab "Đã nghỉ". Trước đây lỗi là trùng UNIQUE khó hiểu, vì dòng xoá mềm vẫn giữ chỗ.
   - Đã thêm cả hai route vào bộ Postman và chạy lại `docs:build`: khớp 140/140 route.
   - Giao diện: trang Nhân viên có tab **Đang làm / Đã nghỉ**, nhớ trên URL bằng `?xem=da-nghi`. Mỗi thẻ có nhãn "Đã nghỉ", dòng "Nghỉ từ dd/mm/yyyy" và nút **Cho đi làm lại** cao 44 px. Hộp xác nhận nói rõ người đó đăng nhập bằng mật khẩu cũ.

**Thử thật** (22/22): admin trên laptop giao diện tối, quản lý chi nhánh trên điện thoại giao diện sáng, console sạch. Các bước đã kiểm:
- Cho nghỉ qua giao diện, rồi thấy người đó ở tab "Đã nghỉ". Tải lại trang vẫn đúng tab.
- Cho đi làm lại, người đó quay về tab "Đang làm".
- Trong DB, `deleted_at` đã gỡ, `token_version` tăng và không còn phiên cũ. Nhật ký ghi `employee.deleted` rồi `employee.restored`.
- Token và refresh token cũ đều bị 401. Đăng nhập bằng mật khẩu cũ thì được.
- Tạo nhân viên trùng email người đã nghỉ thì nhận 409.
- Quản lý chi nhánh khác khôi phục người không thuộc chi nhánh mình thì nhận 404, và không thấy người đó trong danh sách.

Kiểm thêm bằng API: id sai trả 400; khôi phục người đang làm trả 404; khôi phục lần hai trả 404; nhân viên thường trả 403.

![Tab Đã nghỉ, laptop tối](80-anh/25-nhan-vien-da-nghi-laptop-toi.jpg)
![Xác nhận cho đi làm lại](80-anh/26-xac-nhan-cho-di-lam-lai.jpg)
![Tab Đã nghỉ, điện thoại sáng](80-anh/27-nhan-vien-da-nghi-dien-thoai-sang.jpg)

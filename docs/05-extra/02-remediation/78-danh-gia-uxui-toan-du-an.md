# 78 — Đánh giá UX/UI toàn dự án (chấm khắt khe)

Ngày: 2026-12-14 · Nhánh: `backup/main-truoc-giai-doan-a` @ `d4a14fc` · Chỉ đánh giá, **không sửa mã**.

## Cách làm

- Môi trường riêng: DB `bd_ux78_test` + `cs_ux78_test` (migrate + seed), backend :5078, competition-service :5178, web :5278.
  Không đụng DB dev.
- Chrome headless (CDP) đi thử thật bằng cú bấm/gõ: 5 vai (khách vãng lai, khách hàng, nhân viên, quản lý chi nhánh, admin),
  2 khổ (laptop 1366×768, điện thoại 390×844), 2 giao diện (tối/sáng). Tổng cộng 138 lần đo + chụp trang tự động, cộng các lượt đi tay.
- Đo tự động trên mỗi trang: tràn ngang, vùng chạm nhỏ (< 44 px trên điện thoại, < 24 px trên laptop), phần tử không có tên,
  ô nhập không nhãn, tương phản chữ (WCAG AA), chữ < 12 px, lỗi console.
- Đi tay các luồng: đặt sân (khách) từ chọn giờ → xác nhận → "Lịch đặt sân"; khách chưa đăng nhập chọn giờ; đăng nhập sai
  mật khẩu; đăng ký thiếu trường; mở sân → thêm nước → đóng sân & tính tiền (nhân viên); tạo lịch đặt (nhân viên);
  đi bàn phím bằng Tab; tắt hẳn backend để xem trạng thái lỗi.

**Không chấm được**: trợ lý ảo (kế hoạch 77 — cần khoá Gemini, đang tắt nên nút không hiện), màn hình TV và chấm điểm trực tiếp
(chỉ xem qua), thiết bị thật. Chrome chạy locale en-US nên chú thích kiểm tra mặc định của trình duyệt và ô chọn giờ hiện tiếng
Anh / AM-PM — trên máy tiếng Việt sẽ khác, nên mình không tính nặng hai điểm này.

Ảnh minh hoạ: thư mục `78-anh/`.

---

## Điểm tổng: **4,8 / 10**

Phần lõi kỹ thuật (đặt sân, quy tắc giờ, lưu lựa chọn khi đăng nhập, khu thi đấu) làm cẩn thận. Nhưng một khách thật hay
một nhân viên quầy thật sẽ thấy ngay: trang chủ nói tiếng Anh và nói sai, phía nhân viên còn tab "Lịch tuần" chưa làm, danh sách
đặt sân không lọc được, chữ trạng thái là mã máy (`PENDING`, `NORMAL`), ba phong cách thiết kế khác nhau trong một sản phẩm.

| # | Khu vực | Điểm | Nhận xét một dòng |
|---|---|---|---|
| 1 | Nội dung & ngôn ngữ | **3** | Trang chủ gần như toàn tiếng Anh, có thông tin sai; mã máy lộ ra giao diện |
| 2 | Nhất quán thiết kế | **4** | 3 hệ phong cách, emoji làm icon, 4 cách viết tiền, 3 cách viết ngày |
| 3 | Trang chủ | **3** | Đẹp nhưng sai sự thật, chữ mẫu lặp lại, nút chính nằm dưới nếp gấp trên điện thoại |
| 4 | Đặt sân `/dat-san` (khách) | **6,5** | Luồng đúng và chắc, nhưng thanh tóm tắt che chính ô vừa chọn trên laptop |
| 5 | Cửa hàng | **5** | Một sản phẩm/màn hình trên điện thoại, ảnh minh hoạ không phải ảnh thật, lỗi không có "Thử lại" |
| 6 | Thi đấu công khai `/thi-dau` | **7** | Trang tốt nhất; trừ điểm vì bảng bị cắt trên điện thoại và báo lỗi sai khi mất mạng |
| 7 | Tài khoản khách | **5,5** | Không tự sửa được thông tin; số liệu và chữ viết tắt lệch với header |
| 8 | Đăng nhập / đăng ký | **6** | Rõ ràng; lỗi không được đọc cho trình đọc màn hình, gợi ý trông như dữ liệu thật |
| 9 | Vận hành tại quầy (sân, đặt sân, bán lẻ) | **4** | Tab chưa làm, không lọc, không thấy lịch trống khi tạo lịch, luôn thu tiền mặt |
| 10 | Khung quản trị & điều hướng | **4** | 19 mục menu, chỉ thấy 5; icon trùng nhau; không có "bỏ qua menu" |
| 11 | Dashboard & báo cáo | **5** | Số không ghi kỳ, lệch nhau; biểu đồ đường cong uốn sai dữ liệu |
| 12 | Khả năng tiếp cận | **4** | Focus bàn phím rõ (tốt), nhưng hộp thoại quản trị không đóng được bằng Esc, không khoá focus |
| 13 | Trạng thái lỗi / rỗng / tải | **5** | `/dat-san` làm mẫu tốt; các trang khác lệch nhau, có trang báo sai nguyên nhân |

---

## 1. Lỗi nặng — nên sửa trước (P0)

1. **Trang chủ nói sai sự thật.** `HomePage.jsx:161` ghi cứng "LIVE STADIUM SYNC: 8 COURTS OPEN RIGHT NOW" trong khi chi nhánh có
   4 sân và không có gì "live". FAQ hứa "coaching available at checkout" (không có tính năng này) và "protects your payment"
   (đặt sân không trả tiền online). "BWF-certified", "1200 Lux", "sub-second" là lời quảng cáo không có căn cứ. Với một sản phẩm
   đưa vào hồ sơ xin việc, người chấm sẽ đọc đúng mấy dòng này đầu tiên. (ảnh 03)
2. **Trang chủ gần như toàn tiếng Anh** trong khi mọi trang khác là tiếng Việt: tiêu đề, mô tả, 4 thẻ tiện ích, bảng giá
   ("BOOK NOW"), FAQ. Ba thẻ tiện ích dùng chung một câu mẫu "A clean, comfortable environment designed for every training session".
   Tab dưới điện thoại ghi "Profile" (`siteNav.js:157`).
3. **Đặt sân trên laptop 1366×768: thanh tóm tắt che chính ô khách vừa chọn.** Thanh "18:00–19:00 · 90.000đ · ĐĂNG NHẬP ĐỂ ĐẶT"
   cố định ở đáy và đè lên hàng sân thứ 2–3 của lưới. Chọn ô ở Sân số 2 → ô đó nằm ngay dưới thanh, không thấy được mình đã
   chọn gì. Màn đầu tiên chỉ thấy đúng **1 hàng sân**: phần đầu trang (chip "ĐẶT SÂN" + tiêu đề "ĐẶT SÂN" + mô tả + ô chi nhánh +
   dòng "Đang xem: Chi nhánh chính" lặp lại) chiếm ~570 px. (ảnh 01)
4. **Nhân viên: tab "Lịch tuần" là khung chữ giới thiệu, chưa có lịch.** Bấm vào chỉ hiện "Giao Diện Lịch Đặt Sân Tương Tác —
   Lịch hiển thị khung giờ 06:00 - 23:00 trực quan…" (`BookingsPage.jsx:316`), giờ ghi còn sai (giờ mở cửa là 05:00). Một tab
   chưa làm thì phải ẩn đi. (ảnh 04)
5. **Nhân viên: danh sách đặt sân không có bộ lọc nào** — không ngày, không trạng thái, không sân, không tìm SĐT, mặc định cũ nhất
   lên đầu. API đã hỗ trợ `date`, `status`, `sort` nhưng giao diện không dùng. Khi dữ liệu lên vài trăm lượt, lịch hôm nay bị chôn ở
   trang cuối.
6. **Nhân viên tạo lịch đặt mà không nhìn thấy lịch trống.** Khách có lưới 18 cột rất rõ, còn nhân viên chỉ có ô ngày + giờ bắt
   đầu/kết thúc, gõ xong bấm lưu mới biết trùng. Ngược đời: người đặt nhiều nhất lại có công cụ kém nhất.
7. **Mã máy lộ ra giao diện**: `PENDING`/`CONFIRMED` trên thẻ đặt sân nhân viên (`BookingsPage.jsx:273` `toUpperCase()`), ngày
   `2026-12-15`, giờ `18:00:00 - 20:00:00` có cả giây (ảnh 05); hạng khách `NORMAL`, tiền `đ0` (ảnh 06); nhật ký hệ thống ghi
   `auth.login_succeeded`, vai `employee`, thiết bị `node`. Cùng một lịch đó, khách lại thấy "CHỜ XÁC NHẬN" — hai cách gọi cho một
   trạng thái.
8. **Đóng sân & tính tiền luôn là tiền mặt** (`CourtsPage.jsx:306` `paymentMethod: 'cash'`). Không chọn chuyển khoản/QR, không giảm
   giá, không ô "khách đưa / tiền thối", hoá đơn xong không có nút in. Trong khi lúc đang chơi thẻ sân chỉ ghi "tính theo giờ cao/thấp
   điểm khi thanh toán" — nhân viên không trả lời được câu "tới giờ này bao nhiêu rồi em?".

## 2. Lỗi vừa (P1)

### Nhất quán thiết kế
- **Ba hệ phong cách trong một sản phẩm**: khách dùng "Kinetic" (chữ đậm hẹp viết hoa, nền đen xanh neon); khu thi đấu dùng chữ bo
  tròn, nền xanh lá sáng, lề trái khác header (123 px so với 67 px); quản trị dùng Tailwind mặc định với font hệ thống. Trang đăng
  nhập/đăng ký là hệ thứ tư (không header, chữ khác, nút gradient khác).
- **Emoji làm icon** khắp nơi (🏬 🏸 👕 📋 🏆 🎟️ 👥 ✏️ 🗑️ ▶️ 🏁). Trên menu quản trị có icon trùng: 🏆 cho cả "Thi Đấu" và "Giải Đấu",
  👥 cho cả "Khách Hàng" và "Người Chơi", 🎟️ cho "Đặt Sân" và "Lệ Phí Online", 📋 ba lần. Emoji hiển thị khác nhau theo hệ điều hành.
- **Tiền viết 4 kiểu**: `60.000đ`, `0 đ`, `đ0`, `60k`. **Ngày viết 3 kiểu**: `T3 15/12`, `15/12/2026`, `2026-12-15`.
- **Chữ viết tắt tên lệch**: header ghi "NK", trang tài khoản ghi "VK" cho cùng "Nguyễn Văn Khách" (hai hàm tính khác nhau). (ảnh 10)
- **Thứ tự tab dưới điện thoại khác menu laptop**: laptop "Trang chủ · Đặt sân · Cửa hàng · Thi đấu", điện thoại "Trang chủ · Cửa hàng ·
  Đặt sân · Thi đấu".
- Quản trị viết Hoa Từng Chữ kiểu tiếng Anh ("Tổng Quan Vận Hành", "Quản Lý Sân", "Bắt Đầu Tính Giờ"), có dòng nhỏ tiếng Anh trên mỗi
  tiêu đề ("LIVE SYSTEM DASHBOARD", "REALTIME COURT MATRIX", "BOOKING MANAGEMENT", "CUSTOMERS", "RETAIL", "SETTINGS"), nút "Xem Trang Chủ
  Landing", khung đăng nhập "TÀI KHOẢN THỬ NGHIỆM SYSTEM". Chính tả không thống nhất: "Hủy"/"Huỷ", "Xóa"/"hoá đơn".

### Khách hàng
- **Đặt sân trên điện thoại**: màn đầu không thấy một ô giờ nào. Header 80 px + thanh tóm tắt ~140 px + thanh tab 65 px = **34% màn hình
  là phần cố định**. Nút "lên đầu trang" đè lên thanh tóm tắt. Dòng hướng dẫn "Chạm giờ bắt đầu, rồi chạm thêm một ô…" nằm **sau** lưới
  (cần ở trước). Ô giờ cao điểm chỉ khác ô thường ở màu viền — khó phân biệt. Có 66 đoạn chữ dưới 12 px trên trang này.
- Sau khi bấm "Xác nhận đặt sân", trang chuyển sang "Lịch đặt sân"; thẻ lịch không ghi giá và chi nhánh.
- **Trang chủ điện thoại**: thẻ "FAST BOOKING" (đường vào đặt sân) nằm dưới nếp gấp; sơ đồ mặt bằng bị cắt bên phải, không có gợi ý vuốt ngang.
- **Cửa hàng điện thoại**: mỗi sản phẩm cao ~390 px → một sản phẩm một màn hình (7 sản phẩm cao 4.239 px); khung lọc chiếm trọn màn đầu.
  Ảnh là hình minh hoạ 3D (băng cổ tay vẽ thành chiếc găng tay tím) chứ không phải ảnh hàng. Trang chi tiết: nút thêm giỏ nằm dưới nếp gấp,
  không có thanh mua cố định. Đầu trang cửa hàng có nút chính "ĐẶT SÂN NGAY" — sai trang. (ảnh 09)
- **Tài khoản**: khách không tự sửa được tên/SĐT/email ("nhờ nhân viên tại quầy"); ô "Mật khẩu hiện tại" kéo hết bề ngang.
- **Thi đấu công khai**: bảng xếp hạng/danh sách bị cắt ngang trên điện thoại (cột "Đôi" mất), không có dấu hiệu cuộn ngang; tên người ẩn
  "Thành viên 0C16" tương phản 3,87 (dưới 4,5).

### Nhân viên / quản trị
- **Menu bên trái 19 mục, mỗi mục cao 72 px → chỉ thấy 5**, phải cuộn menu (1.416 px trong khung 508 px) mới tới Bán lẻ, Khách hàng, Báo cáo…
  Trên điện thoại thanh dưới của admin dành chỗ cho "Sơ Đồ Mặt Bằng" (việc làm một lần) thay vì "Đặt Sân" (việc làm hằng giờ).
- Đầu mỗi trang tốn ~240 px cho thẻ tài khoản + dòng tiếng Anh + tiêu đề + mô tả; dashboard còn có thẻ "Badminton Digital Core — Tối ưu
  hóa đặt sân & quản lý thiết bị thời gian thực" không có chức năng.
- **Quản lý sân**: mỗi sân là một thẻ to (3 thẻ/hàng trên laptop, 1 thẻ/màn trên điện thoại) — chi nhánh 8 sân phải cuộn mới thấy hết. Nút
  sửa và xoá sân là emoji 16×16 px **đứng sát nhau**. Hành động chính "Đóng Sân & Tính Tiền" tô đỏ như nút nguy hiểm. Thêm nước/cầu mỗi lần
  chỉ được một loại.
- **Bán lẻ (POS)**: không có ô tìm sản phẩm, thẻ sản phẩm không ghi tồn kho, giá viết "+ 35.000đ" dễ đọc thành phụ thu.
- **Trang trống "Chưa có lịch đặt sân nào trong hệ thống"** (thật ra là "ở chi nhánh này") không có lối đi tiếp.
- **Dashboard**: biểu đồ doanh thu theo ngày vẽ đường cong trơn qua 7 điểm — đường uốn xuống tận 0 giữa hai ngày, gợi ý số liệu không có
  thật; doanh thu theo ngày nên là cột (ảnh 07). "Tỷ lệ lấp đầy 0%" trong khi buổi giao lưu đang chiếm 3 sân. Báo cáo ghi "Tổng doanh thu
  4.845.000 đ" không nói kỳ nào.
- **Người chơi (thi đấu)**: 108 đoạn chữ dưới 12 px, 59 chỗ thiếu tương phản, bảng bị cắt trên điện thoại. (ảnh 12)
- Nhân viên mở trang nào cũng gọi `GET /api/v1/branches` và nhận 403 (lỗi đỏ trong console).

### Khả năng tiếp cận
- **Hộp thoại dùng chung phía quản trị** (`components/UIComponents.jsx` `Modal`, dùng ở 9 trang): không `role="dialog"`/`aria-modal`,
  **không đóng bằng Esc**, không giữ focus trong hộp, nút "✕" không có tên, không khoá cuộn nền, không render ra `body` → dải 32 px trên cùng
  không bị phủ mờ và đầu thẻ sân vẽ đè lên lớp phủ. (Hộp xác nhận đặt sân của khách thì làm đúng — nên dùng lại nó.)
- **Không có liên kết "Bỏ qua tới nội dung"**: đi bằng phím Tab, khách phải qua 12 mục header, nhân viên qua ~19 mục menu mới tới nội dung.
- Nút đổi giao diện và giỏ hàng có tên là emoji ("☀️", "🛒"); nút thu gọn menu là "◀".
- Thông báo lỗi đăng nhập không nằm trong vùng `role="alert"`/`aria-live` — trình đọc màn hình không đọc.
- Vùng chạm nhỏ: nút giỏ/menu 40×40 trên điện thoại, link 15 px trong header, nút "Tải lại" 32×16, chip lọc 26 px trong bảng xếp hạng.
- Trang quản trị có **2 thẻ `<h1>`** (logo "Digital Admin" cũng là h1).
- Giao diện sáng phía quản trị: nhãn nhóm menu ("TỔNG QUAN", "VẬN HÀNH") tương phản 2,54, cỡ 10 px.
- Điểm cộng: focus bàn phím có viền 3 px rõ ràng trên mọi trang đã thử; `lang="vi"` đúng.

### Trạng thái lỗi / rỗng
- Tắt backend: `/dat-san` báo "Chưa tải được lịch sân" + nút "Thử lại" (tốt) nhưng ô chi nhánh kẹt "Đang tải…" mãi (ảnh 02). Cửa hàng báo lỗi
  nhưng không có nút thử lại. **Thi đấu báo "Tính năng thi đấu chưa được bật — hệ thống chưa cấu hình"** — sai nguyên nhân (là mất mạng), và
  mục "Thi đấu" biến khỏi menu (ảnh 08).
- Đường dẫn không tồn tại (`/khong-ton-tai`) im lặng quay về trang chủ — không có trang 404.

### Kỹ thuật ảnh hưởng trải nghiệm
- Mọi trang cùng một tiêu đề tab "Badminton Digital - Sân Cầu Lông & Đặt Sân Trực Tuyến Premium" — mở 5 tab không phân biệt được.
- Không có favicon (404), không có `meta description`.
- Cảnh báo React Router v7 (`v7_relativeSplatPath`) trên mọi trang.

## 3. Điểm làm tốt (giữ nguyên)

- Luồng đặt sân của khách chặt: giới hạn 3 giờ/14 ngày, hộp xác nhận ghi đủ chi nhánh–sân–ngày–giờ–tạm tính, focus vào "Quay lại" (an toàn),
  khách chưa đăng nhập thấy rõ "ĐĂNG NHẬP ĐỂ ĐẶT" và lựa chọn được giữ lại.
- Khu thi đấu công khai: thẻ giải rõ trạng thái, thanh số chỗ còn, tách "đang mở / đang diễn ra / kết quả"; bảng điều khiển buổi giao lưu cho
  nhân viên dễ dùng (bấm điểm, nhập tỉ số, số to).
- Giao diện sáng phía khách sạch, không tràn ngang ở bất kỳ trang nào đã đo (0/138).
- Hoá đơn sau khi đóng sân rõ ràng (số hoá đơn, tiền sân, phụ kiện, đã thu).

## 4. Đề xuất thứ tự sửa

| Ưu tiên | Việc | Ước lượng |
|---|---|---|
| 1 | Viết lại trang chủ bằng tiếng Việt, bỏ mọi câu sai sự thật, đưa thẻ đặt sân lên màn đầu điện thoại | nhỏ |
| 2 | Một bộ "nhãn hiển thị" dùng chung: trạng thái, hạng, vai, ngày `T3 15/12/2026`, giờ `18:00`, tiền `60.000đ` | nhỏ |
| 3 | Ẩn tab "Lịch tuần" cho tới khi làm; thêm lọc ngày/trạng thái/SĐT cho danh sách đặt sân, mặc định "hôm nay" | vừa |
| 4 | Thay `Modal` quản trị bằng hộp thoại có Esc + focus trap + portal (đã có sẵn bên `/dat-san`) | nhỏ |
| 5 | `/dat-san`: thu gọn đầu trang, không cho thanh tóm tắt che lưới (chừa khoảng đệm đáy hoặc chỉ hiện trên điện thoại), đưa hướng dẫn lên trước lưới | nhỏ |
| 6 | Tạo lịch đặt phía nhân viên dùng lại lưới ngày của khách | vừa |
| 7 | Đóng sân: chọn phương thức, giảm giá có lý do, tiền khách đưa/thối, in hoá đơn; thẻ sân hiện tạm tính đang chạy | vừa |
| 8 | Gọn menu quản trị (mục 44 px, gom nhóm thu gọn được, icon SVG không trùng), thêm "Bỏ qua tới nội dung", đổi mục thanh dưới cho admin | vừa |
| 9 | Tiêu đề tab theo trang, favicon, trang 404, thông báo lỗi đúng nguyên nhân + nút thử lại ở mọi trang | nhỏ |
| 10 | Thống nhất một hệ thiết kế (chọn Kinetic hoặc phong cách khu thi đấu) cho đăng nhập, thi đấu và quản trị | lớn |

## 5. Số đo tự động (tóm tắt)

| Vai / khổ | Số trang | Tràn ngang | Có vùng chạm nhỏ | Có chữ < 12 px | Có chỗ thiếu tương phản |
|---|---|---|---|---|---|
| Khách vãng lai — laptop / điện thoại | 13 / 13 | 0 / 0 | 12 / 12 | 9 / 11 | 4 / 5 |
| Khách hàng — laptop / điện thoại | 11 / 11 | 0 / 0 | 11 / 11 | 9 / 11 | 0 / 1 |
| Nhân viên — laptop / điện thoại | 6 / 6 | 0 / 0 | 5 / 6 | 6 / 6 | 6 / 4 |
| Admin — laptop / điện thoại | 22 / 22 | 0 / 0 | 22 / 22 | 22 / 22 | 22 / 13 |

(Đếm ở giao diện tối; giao diện sáng đo thêm 5–6 trang chính mỗi vai.)

Lưu ý: bộ đo tương phản bỏ qua chữ nằm trên nền ảnh/gradient (không tính được), nên số chỗ thiếu tương phản là **mức tối thiểu**.
Ngưỡng vùng chạm 44 px trên điện thoại là chuẩn khắt khe (Apple/WCAG AAA); các nút 40 px vẫn bấm được nhưng bị tính là nhỏ.

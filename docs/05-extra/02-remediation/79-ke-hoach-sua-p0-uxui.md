# 79 — Kế hoạch sửa nhóm P0 của báo cáo UX/UI 78

Ngày: 2026-12-14 · Nhánh: `ke-hoach-79-sua-p0-uxui`, tách từ `backup/main-truoc-giai-doan-a` @ `d4a14fc`.
Gộp vào `backup/main-truoc-giai-doan-a`, **không đụng `main`**. Chưa sửa mã: chờ duyệt.

Nguồn: [78-danh-gia-uxui-toan-du-an.md](78-danh-gia-uxui-toan-du-an.md) §1 (8 lỗi P0) và hộp thoại quản trị ở §2
(lỗi tiếp cận nặng nhất, sửa cùng lúc vì đợt 3–4 đều dùng hộp thoại đó).

## Phạm vi

Kế hoạch có **4 đợt**. Mỗi đợt có test, được thử thật bằng cú bấm trên laptop 1366×768 và điện thoại 390×844
(môi trường riêng, DB thử), có báo cáo kết quả, rồi chờ duyệt mới gộp. Các đợt không phụ thuộc nhau, trừ khi ghi rõ.

| Đợt | Lỗi P0 (số theo báo cáo 78) | Đụng tới | Cỡ |
|---|---|---|---|
| 1 | 1, 2 trang chủ; 3 thanh tóm tắt `/dat-san` | chỉ giao diện khách | nhỏ |
| 2 | 7 mã máy lộ ra; hộp thoại quản trị | giao diện, bộ nhãn dùng chung | nhỏ |
| 3 | 4 tab "Lịch tuần"; 5 không lọc; 6 tạo lịch không thấy lịch trống | chỉ giao diện nhân viên | vừa |
| 4 | 8 đóng sân luôn tiền mặt | chỉ giao diện nhân viên (API đã hỗ trợ) | vừa |

**Ngoài phạm vi**: toàn bộ P1 (thống nhất hệ thiết kế, icon SVG, menu quản trị, 404, tiêu đề tab…), trợ lý ảo, thi đấu.

---

## Đợt 1 — Trang chủ và thanh tóm tắt đặt sân

### 1a. Trang chủ nói đúng và nói tiếng Việt (`pages/Home/HomePage.jsx`)
- Bỏ mọi câu không có căn cứ:
  - "LIVE STADIUM SYNC: 8 COURTS OPEN RIGHT NOW" (dòng 161), ghi cứng.
  - "BWF-certified", "BWF 5.0mm Mat", "1200 Lux", "sub-second".
  - "Personal coaching" và câu FAQ "coaching available at checkout" (tính năng không tồn tại).
  - "protects your payment" (đặt sân không trả tiền online).
- Thay bằng số thật lấy từ `/public/courts` mà trang đã gọi: số sân của chi nhánh đang chọn, giờ mở cửa, giá thấp nhất.
  Không có số thì không hiện dòng đó, không có số giả.
- Dịch toàn bộ phần nội dung sang tiếng Việt: tiêu đề, mô tả, 4 thẻ tiện ích (mỗi thẻ một câu riêng, bỏ câu mẫu lặp),
  bảng giá ("BOOK NOW" → "Đặt sân"), FAQ. Câu hỏi FAQ chỉ nói những gì hệ thống làm thật: đặt trước tối đa 14 ngày,
  tối đa 3 giờ mỗi lượt, huỷ trước giờ chơi, thanh toán tại quầy, thuê vợt/cầu tại quầy.
- Tab dưới điện thoại "Profile" → "Tài khoản" (`components/site/siteNav.js:157`, có test sẵn trong `siteNav`).
- Trên điện thoại đưa thẻ "Đặt sân nhanh" (`BookingCta`, `id="booking-cta"`) lên màn đầu, ngay dưới tiêu đề.
- **Test**: một test render `HomePage` bằng `react-dom/server` khẳng định không còn các chuỗi trên ("COURTS OPEN",
  "coaching", "BWF", "Lux", "sub-second", "Profile"). Test `siteNav` sửa nhãn mới.

### 1b. Thanh tóm tắt không che ô vừa chọn (`pages/Booking/`)
- Hiện nay từ 1024 px trở lên thanh dùng `lg:sticky lg:bottom-4` nên dính đáy màn hình, đè lên hàng sân thứ 2–3.
- Sửa: từ 1024 px trở lên thanh **nằm trong luồng, ngay trên lưới, không dính** (bỏ `lg:sticky`). Khách chọn ô nào
  thì ô đó vẫn ở chỗ khách vừa bấm, còn thanh nằm phía trên. Dưới 1024 px giữ nguyên (thanh cố định trên thanh tab,
  trang đã có `pb-40` chừa chỗ).
- Thu gọn đầu trang để màn đầu 1366×768 thấy đủ 4 sân:
  - bỏ dòng "Đang xem: …" lặp lại tên chi nhánh đã có trong ô chọn;
  - đặt ô chi nhánh và dải ngày trên cùng một hàng từ `lg`;
  - đưa dòng hướng dẫn "Chạm giờ bắt đầu…" lên **trước** lưới.
- **Đo khi thử**: ở 1366×768 và 1280×720, sau khi chọn một ô ở từng sân, ô đó không bị phần tử nào khác đè
  (dùng `elementFromPoint` tại tâm ô), và cả 4 sân nằm trong màn đầu.

## Đợt 2 — Nhãn hiển thị dùng chung và hộp thoại quản trị

### 2a. Bộ nhãn hiển thị (`utils/displayLabels.js`, mới, có Vitest)
Một chỗ duy nhất đổi mã máy thành chữ cho người đọc:
- Trạng thái đặt sân: `pending` "Chờ xác nhận", `confirmed` "Đã xác nhận", `cancelled` "Đã huỷ", `completed` "Đã chơi".
  Dùng **đúng chữ khách đang thấy** ở `/my-bookings` để hai bên gọi cùng một tên (gom về một nguồn, trang khách dùng lại).
- Hạng khách (`NORMAL`…), vai (`admin` "Quản trị", `branch_manager` "Quản lý chi nhánh", `employee` "Nhân viên",
  `customer` "Khách hàng"), hành động nhật ký (`auth.login_succeeded` "Đăng nhập thành công"…; mã chưa có bản dịch
  thì hiện nguyên mã, kèm test liệt kê mọi mã backend đang ghi để không sót).
- Định dạng: ngày `T3 15/12/2026`, giờ `18:00` (bỏ giây), tiền `60.000đ` (dùng lại `formatVnd` của `utils/shop.js`,
  sửa chỗ đang ra `đ0`).
- Áp vào các chỗ báo cáo 78 đã chỉ ra: thẻ đặt sân nhân viên (`BookingsPage.jsx:273` bỏ `toUpperCase()`), danh sách
  khách hàng (hạng, tiền), nhật ký hệ thống (hành động, vai). Các trang khác để P1.

### 2b. Hộp thoại quản trị (`components/UIComponents.jsx` `Modal`, dùng ở 9 trang)
Viết lại bên trong `Modal`, **giữ nguyên props** (`isOpen`, `onClose`, `title`, `children`) để 9 trang không phải sửa:
- render ra `document.body` (dùng lại `pages/Booking/components/Portal.jsx`, chuyển lên `components/`);
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` trỏ vào tiêu đề;
- Esc để đóng, giữ focus trong hộp và trả focus về nút đã mở hộp (dùng lại `focusTrap.js` của `/dat-san`, cũng chuyển lên);
- nút ✕ có `aria-label="Đóng"`, vùng bấm 44×44 px;
- khoá cuộn nền khi mở.
- Ngoại lệ: hộp đang gửi dữ liệu (ví dụ "Đang mở sân…") thì Esc không đóng, để không bỏ dở thao tác.
- **Test**: render bằng `react-dom/server` kiểm tra `role`, `aria-*`, tên nút đóng. Esc, focus và cuộn nền kiểm
  bằng Chrome thật trên cả 9 trang.

## Đợt 3 — Đặt sân phía nhân viên (`pages/Bookings/BookingsPage.jsx`)

### 3a. Thay tab "Lịch tuần" (khung chữ chưa làm) bằng tab "Lịch ngày" có thật
- Dùng lại lưới ngày của khách: `GET /public/availability/day` + `CourtGrid`/`PhoneGrid` của `/dat-san`, chi nhánh =
  chi nhánh đang làm việc của nhân viên. API này chỉ trả trạng thái ô, không có dữ liệu khách.
- Bấm ô trống → mở form tạo lịch đã điền sẵn sân, ngày, giờ bắt đầu và kết thúc. Kéo dài nhiều giờ như phía khách,
  nhưng **không giới hạn 3 giờ** (nhân viên không bị giới hạn ở server).
- Bấm ô đã đặt → chuyển sang tab danh sách, lọc đúng ngày và sân đó.
- Tự tải lại khi có sự kiện `booking:changed` (trang đã nghe sự kiện này).
- Không làm lịch theo tuần ở đợt này. Tên tab đổi thành "Lịch ngày" cho đúng thứ nó hiện.

### 3b. Bộ lọc cho danh sách
- Lọc theo ngày (mặc định **hôm nay**, có nút "Tất cả ngày"), trạng thái, sân; sắp xếp gần nhất trước khi xem tất cả ngày.
  API `GET /bookings` đã nhận `date`, `status`, `courtId`, `sort`.
- Tìm theo SĐT hoặc tên khách **trong ngày đang xem**, lọc ngay trên trình duyệt. Khi đã chọn ngày, trang tải cả ngày
  (`limit=100`, mức tối đa server cho phép) nên tìm được hết lịch của ngày đó. Khi xem "Tất cả ngày" thì ô tìm bị khoá,
  kèm dòng "Chọn một ngày để tìm theo SĐT/tên".
  *(Cập nhật 2026-12-15: chủ dự án chưa cho đổi API, nên bỏ phương án thêm tham số `search` cho `GET /bookings`.
  Nếu sau này cho phép thì thêm tham số đó để tìm được trên mọi ngày.)*
- Bộ lọc nằm trên URL (`?date=&status=&courtId=&search=`) để tải lại trang hay quay lại không mất.
- Trang trống ghi đúng ngữ cảnh ("Không có lịch nào khớp bộ lọc ở chi nhánh này") kèm nút "Xoá bộ lọc".

### 3c. Form tạo lịch thấy lịch trống
- Đổi ngày trong form thì hiện ngay dải ô giờ của sân đã chọn (cùng nguồn dữ liệu như 3a). Ô đã kín không chọn được.
  Server vẫn kiểm tra lần cuối như hiện nay.

## Đợt 4 — Đóng sân và tính tiền (`pages/Courts/CourtsPage.jsx`)

API `POST /payments/checkout` **đã nhận** `paymentMethod` (`cash`/`transfer`), `discountAmount`, `isDiscountPercent`,
`discountReason`, và trả `qrCodeUrl` khi chuyển khoản. Màn bán lẻ (`pages/Retail/PosTab.jsx`) đã làm đúng phần này,
nên đợt 4 làm giống bán lẻ, không đổi backend.
- **Phương thức**: Tiền mặt / Chuyển khoản. Chuyển khoản chỉ hiện khi đã cấu hình (`transferEnabled`, như bán lẻ);
  chọn xong thì hiện mã QR từ kết quả.
- **Giảm giá**: số tiền hoặc %, bắt buộc có lý do. Nhân viên bị giới hạn theo `discount_policy`: hiện giới hạn đó ngay
  trong form, server vẫn là chỗ chặn cuối.
- **Khách đưa / tiền thối** (chỉ với tiền mặt): ô "Khách đưa", nút nhanh (đúng số, 50.000đ, 100.000đ, 200.000đ,
  500.000đ), dòng "Tiền thối" tính sẵn, cảnh báo khi đưa thiếu. Phần này chỉ để thu ngân đọc, không gửi lên server.
  Tính bằng một hàm thuần có Vitest.
- **In hoá đơn**: nút "In hoá đơn" sau khi thanh toán, in khổ 80 mm bằng CSS `@media print` (`window.print()`),
  không cần thư viện.
- **Tạm tính khi sân đang chơi**: thẻ sân có nút "Tạm tính", gọi đúng nguồn số tiền mà hộp đóng sân đang dùng
  (`GET /sessions/:id` → `checkoutPreview`), hiện "Tới giờ này: 135.000đ (1 giờ 30 phút, gồm 2 nước)".
  Chỉ tải khi bấm, không tải sẵn cho mọi sân.
- Nút "Đóng sân & tính tiền" đổi từ màu đỏ (màu của nút nguy hiểm) sang màu nút chính.

---

## Cách thử và báo cáo (mỗi đợt)

- Môi trường riêng: DB thử có chữ `test`, cổng riêng, không đụng DB dev.
  Có thể dùng lại bộ :5078/:5178/:5278 đang chạy, trỏ sang nhánh đợt.
- Chạy `npm test` của frontend (và backend ở đợt 3) cùng `npm run build`.
- Đi tay bằng Chrome thật: 5 vai liên quan × laptop 1366×768 / điện thoại 390×844 × tối/sáng, chạy lại bộ đo tự động
  của báo cáo 78 trên các trang đã sửa, so số trước và sau.
- Mỗi đợt có một báo cáo `79-ket-qua-dot-N-….md` kèm ảnh trước/sau trong `79-anh/`.

## Câu hỏi cần chủ dự án trả lời

1. **Trang chủ**: giữ các chữ thương hiệu kiểu "FAST BOOKING", "KINETIC" bằng tiếng Anh như trang trí, hay dịch hết?
   Đề xuất: giữ đúng tên thương hiệu "Badminton Digital", còn lại dịch hết.
2. **Đặt sân trên laptop**: đồng ý đưa thanh tóm tắt lên **trên lưới, không dính**? Phương án khác là để dưới lưới
   và không dính, nhưng khi đó với chi nhánh 8 sân, khách phải cuộn xuống mới thấy nút đặt.
3. **Tab "Lịch ngày"** thay cho "Lịch tuần" (không làm lịch tuần): được không?
4. **Thứ tự làm**: đề xuất 1 → 2 → 3 → 4. Đợt 2 nên làm trước 3–4 vì hai đợt đó dùng hộp thoại mới.
5. Báo cáo 78 và ảnh hiện chưa commit. Đề xuất commit chung với kế hoạch này trên nhánh `ke-hoach-79-sua-p0-uxui`.

## Quyết định (2026-12-15)

Chủ dự án duyệt làm cả 4 đợt: chỉ sửa UX/UI, **không đổi logic backend hay API** khi chưa được cho phép. Những câu không
ảnh hưởng lớn thì để mình tự quyết. Vì vậy cả 5 câu hỏi trên theo phương án đề xuất. Riêng phần tìm theo SĐT ở đợt 3 làm
trên trình duyệt, không thêm tham số API (xem §3b).

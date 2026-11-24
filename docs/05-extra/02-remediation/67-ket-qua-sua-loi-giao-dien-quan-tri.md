# Kết quả 67 — Sửa ba lỗi giao diện phía quản trị

Nhánh `fix/ke-hoach-67-loi-giao-dien-quan-tri`, cắt từ `backup/main-truoc-giai-doan-a` @ `0a2f70f`.
Bạn gửi ba ảnh chụp kèm lời "fix lại UI đi đang lỗi kìa" (24/11/2026). Chỉ sửa đúng ba chỗ đó. **Chưa merge, chưa push.**

## 1. Ba lỗi, nguyên nhân và cách sửa

| # | Bạn thấy | Nguyên nhân (đã đo) | Sửa |
|---|---|---|---|
| 1 | `/audit` (Nhật ký hệ thống): mở ô chọn "Nhóm", các dòng gần như không đọc được | Trang chưa báo cho trình duyệt là đang ở chế độ tối (`color-scheme` = `normal`). Vì vậy trình duyệt vẽ popup của `<select>` nền **trắng**, còn chữ option lại kế thừa màu **sáng** `rgb(226,232,240)` của ô. Lỗi có ở mọi `<select>` trong chế độ tối, không riêng trang này. | `frontend/src/index.css`: `html.dark { color-scheme: dark; }`. Popup chọn, lịch của ô ngày và thanh cuộn do trình duyệt vẽ sẽ tối theo. Chế độ sáng không đổi, vì `.kinetic-light` vẫn đặt `light`. |
| 2 | `/employees`: tiêu đề hộp sửa là "Chỉnh Sửa Nhân Viên: **undefined**" | Tiêu đề đọc `employee.fullName`, nhưng API trả tên ở `employee.user.fullName`. Thẻ nhân viên thì đọc đúng chỗ. | Hàm thuần mới `pages/Employees/employeeName.js`, dùng cho cả thẻ lẫn tiêu đề, kèm 3 test Vitest. |
| 3 | `/history`: hộp "Huỷ hoá đơn" bị lệch, tràn xuống đáy và bị cắt; sidebar không bị làm tối | Hộp `fixed` nằm **trong** thẻ bảng có `backdrop-blur-sm overflow-hidden`. `backdrop-filter` biến thẻ đó thành khung chứa của phần tử `fixed`, nên hộp neo theo thẻ, không theo màn hình. | `HistoryPage.jsx`: vẽ hộp bằng `createPortal(…, document.body)`. Nội dung và hành vi của hộp giữ nguyên. |

## 2. Đo trước / sau

Chrome thật, đăng nhập admin, cùng backend :5000. "Trước" là Vite :5198 chạy code backup (kết quả giống :5174 của bạn); "sau" là :5198 sau khi sửa. Script: `probe67.js`.

| Kiểm | Trước | Sau: tối, laptop | Sau: tối, điện thoại | Sau: sáng, laptop |
|---|---|---|---|---|
| `color-scheme` của 4 ô lọc ở `/audit` | `normal`, popup trắng + chữ sáng | `dark` | `dark` | `normal`, chữ tối như cũ |
| Tiêu đề hộp sửa nhân viên | `…: undefined` | `…: Nhân Viên Thu Ngân` | như laptop | như laptop |
| Hộp huỷ hoá đơn: lớp phủ đủ màn hình | **không** | có | có | có |
| Hộp huỷ hoá đơn: lệch khỏi giữa màn hình | **166 px** | 0 px | 0 px | 0 px |
| Ô lý do và nút "Xác nhận huỷ" nằm trong màn hình | có ở 1440×900 (ảnh của bạn ở màn thấp hơn thì bị cắt) | có | có | có |
| Bấm "Đóng" thì hộp đóng, không huỷ gì | có | có | có | có |
| Lỗi console / request hỏng | chỉ `404 /favicon.ico` của Vite dev (có từ trước) | như trước | như trước | như trước |

Không bấm "Xác nhận huỷ" lần nào, nên không hoá đơn nào bị huỷ.

Popup của `<select>` là cửa sổ riêng của trình duyệt, Chrome headless không chụp được. Vì vậy lỗi 1 được kiểm bằng giá trị `color-scheme` đo trên trang, ở bảng trên.

### Ảnh

Hộp huỷ hoá đơn, **trước** (lệch, sidebar không tối):

![trước](67-anh/truoc-huy-hoa-don-laptop.png)

**Sau**, laptop và điện thoại:

![sau laptop](67-anh/sau-huy-hoa-don-laptop.png)
![sau điện thoại](67-anh/sau-huy-hoa-don-dien-thoai.png)

Hộp sửa nhân viên, trước / sau:

![trước](67-anh/truoc-sua-nhan-vien.png)
![sau](67-anh/sau-sua-nhan-vien.png)

## 3. Bộ tự động

- Vitest: 685/685 (thêm 3 test).
- ESLint: 0 lỗi.
- `vite build`: đạt; CSS build có `html.dark{color-scheme:dark}`.

Backend không đổi gì nên không chạy lại bộ backend.

## 4. Tìm thấy thêm, chưa sửa (cần bạn quyết)

Hai lớp phủ `fixed` khác ở phía quản trị cũng được vẽ bên trong trang, và đo thì cùng họ lỗi nhưng nhẹ hơn nhiều (`probe67b.js`, laptop 1440×900, chế độ tối):

| Lớp phủ | Đo được | Ảnh hưởng |
|---|---|---|
| Ngăn chi tiết của `/audit` (bấm một dòng) | Lớp phủ bắt đầu ở y = 24 px, không phải 0 | Dải 24 px trên cùng không bị làm tối; nội dung ngăn vẫn đọc đủ. |
| Hộp "Xem chi tiết" ở `/activity-log` | Lớp phủ bắt đầu ở y = 32 px, hộp lệch 16 px | Dải 32 px trên cùng không bị làm tối; hộp vẫn nằm trọn trong màn hình. |

Cách sửa giống lỗi 3: vẽ qua `createPortal` vào `<body>`. Bạn không chỉ hai chỗ này nên tôi chưa động vào.

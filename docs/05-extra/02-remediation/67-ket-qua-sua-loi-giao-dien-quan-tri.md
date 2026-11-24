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

## 4. Đợt 2: hai lớp phủ khác cùng họ lỗi (bạn duyệt "Sửa luôn")

Khi kiểm thêm, tôi thấy hai lớp phủ `fixed` khác ở phía quản trị cũng được vẽ trong vùng nội dung của `SidebarLayout`, và cũng lệch.
- Nguyên nhân là khung `h-screen` của layout bị cuộn, ví dụ khi `scrollIntoView` hoặc focus một phần tử: đo được `scrollTop` = 60 sau một lần `scrollIntoView`.
- Khi đó lớp phủ lệch xuống theo, để hở một dải không bị làm tối ở trên cùng.

Sửa giống lỗi 3: vẽ qua `createPortal(…, document.body)`. Đổi ở `pages/Audit/AuditPage.jsx` (`Detail`) và `pages/ActivityLog/ActivityLogPage.jsx` (`LogDetailModal`).
- Cả hai được vẽ ngoài bảng; dòng bảng của `/audit` có `onClick` nhưng không bọc lớp phủ, nên click bên trong lớp phủ không lan ngược lên dòng.
- Ở `/history`, nút huỷ nằm trong ô bảng, nhưng dòng không có `onClick`.

| Lớp phủ | Trước | Sau: laptop 1440×900 | Sau: điện thoại 390×844 |
|---|---|---|---|
| Ngăn chi tiết của `/audit` (bấm một dòng) | bắt đầu ở y = 24 px, dải trên cùng không bị làm tối | y = 0, phủ kín | y = 0, phủ kín |
| Hộp "Xem chi tiết" ở `/activity-log` | bắt đầu ở y = 32 px, hộp lệch 16 px | y = 0, hộp đúng giữa | y = 0, hộp đúng giữa |

Ngăn chi tiết `/audit`, trước / sau:

![trước](67-anh/truoc-ngan-chi-tiet-audit.png)
![sau](67-anh/sau-ngan-chi-tiet-audit.png)

Hộp chi tiết `/activity-log` trên điện thoại, sau khi sửa:

![sau điện thoại](67-anh/sau-chi-tiet-activity-log-dien-thoai.png)

Sau đợt 2, chạy lại toàn bộ kiểm ở mục 2 trên laptop và điện thoại, kết quả không đổi: ô chọn `dark`, tiêu đề đúng tên, hộp huỷ hoá đơn đúng giữa. Bộ tự động: Vitest 685/685, ESLint 0 lỗi, build đạt.

Chưa sửa, cũng không thuộc phạm vi lần này: chính khung `h-screen` của layout còn có thể bị cuộn lệch khi trang gọi `scrollIntoView`. Lớp phủ giờ không bị ảnh hưởng nữa.

## 5. Đợt 3: Edge vẫn vẽ danh sách thả xuống nền trắng

Bạn thử trên Edge ở :5198 và gửi ảnh: danh sách của ô "Nhóm" vẫn nền trắng, chữ sáng.
- Edge trên Windows dùng ô điều khiển kiểu Fluent của riêng nó và **không theo `color-scheme`** cho popup này. Chrome headless thì theo, nên bảng đo ở mục 2 không bắt được lỗi.
- Sửa thêm trong `index.css`: `html.dark option, html.dark optgroup { background-color: #0f172a; color: #e2e8f0; }`. Chromium và Edge đều vẽ popup theo màu nền/chữ của từng `<option>`.
- Đo lại trên trang: option có nền `rgb(15,23,42)` và chữ `rgb(226,232,240)`; chế độ sáng không bị ảnh hưởng vì luật chỉ áp dưới `html.dark`. Bộ tự động: Vitest 685/685, ESLint 0 lỗi, build đạt (CSS có luật trên).
- **Chưa có ảnh chụp popup.** Popup là cửa sổ riêng của hệ điều hành; muốn chụp phải chụp cả màn hình. Lần thử đó chụp nhầm cửa sổ khác trên máy bạn, nên tôi đã xoá ảnh và không chụp màn hình nữa. Phần này cần bạn xác nhận bằng mắt trên Edge.

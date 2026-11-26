# Kế hoạch 71 — Sửa 4 phát hiện E1–E4 từ E2E (kế hoạch 70 · P2)

Nhánh kế hoạch: `docs/ke-hoach-71-sua-e1-e4`, cắt từ backup @ `07401ac`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt.** Q1–Q3 đã có câu trả lời (26/11), xem cuối file.

Nguồn: báo cáo `70-ket-qua-p2-e2e.md` §4. Bốn lỗi đều nằm ở giao diện. Chỉ E3 cần thêm một chút backend.

## Thứ tự và nhánh
Mỗi lỗi một nhánh, cắt từ backup. Mỗi nhánh có báo cáo kết quả riêng và chờ bạn duyệt trước khi merge vào backup.

| Thứ tự | Lỗi | Nhánh | Cỡ |
|---|---|---|---|
| 1 | E4 nhãn trang đăng nhập | `fix/ke-hoach-71-e4-nhan-dang-nhap` | nhỏ |
| 2 | E2 thẻ thiết bị không làm mới | `fix/ke-hoach-71-e2-thiet-bi` | nhỏ |
| 3 | E1 admin trên điện thoại không đổi được chi nhánh | `fix/ke-hoach-71-e1-chi-nhanh-dien-thoai` | nhỏ–vừa |
| 4 | E3 quầy không chốt được đơn online | `fix/ke-hoach-71-e3-chot-don-online` | vừa |

Làm các lỗi nhỏ trước để bộ E2E bớt dần chỗ đi vòng. Nhánh sau cắt từ backup sau khi nhánh trước đã merge.

---

## E4 🟢 — Nhãn ở `/login` (và hai trang cùng kiểu) không gắn với ô nhập
**Hiện trạng:**
- `pages/Login/LoginPage.jsx` có 2 `<label>` nhưng không có `htmlFor` nào.
- `ForgotPasswordPage.jsx` (1 nhãn) và `ResetPasswordPage.jsx` (2 nhãn) bị y như vậy.
- `RegisterPage.jsx` đã gắn đủ cả 5 nhãn.

**Sửa:**
- Mỗi cặp nhãn/ô có `id` + `htmlFor`.
- Không đổi giao diện.

**Kiểm:**
- Test Vitest render bằng `react-dom/server` (cách repo đang dùng): mỗi `<label>` trong 3 trang trỏ tới đúng một ô có `id` đó.
- E2E luồng 1 và luồng 6 chuyển sang `getByLabel('Số điện thoại hoặc Email')` / `getByLabel('Mật khẩu')`, bỏ cách chọn theo thuộc tính.

## E2 🟢 — Thẻ "Thiết bị đăng nhập" vẫn hiện thiết bị đã bị đăng xuất sau khi đổi mật khẩu
**Hiện trạng:** Đổi mật khẩu thì server xoá mọi phiên và cấp cặp token mới cho chính thiết bị này. Nhưng `DevicesCard` chỉ tải danh sách một lần lúc mở trang.

**Sửa:**
- `AccountPage` giữ một số đếm `devicesVersion` và tăng nó khi đổi mật khẩu thành công.
- `DevicesCard` nhận `refreshKey` và tải lại khi số này đổi.

**Kiểm:** E2E luồng 6 bỏ bước "tải lại trang" trước khi kiểm danh sách. Ngay sau "Đã đổi mật khẩu." danh sách phải chỉ còn thiết bị hiện tại.

## E1 🟠 — Admin dùng điện thoại không đổi được chi nhánh
**Hiện trạng:**
- Trong `layouts/SidebarLayout.jsx`, ô chọn chi nhánh và khối tài khoản nằm trong `hidden md:flex`, nên chỉ hiện từ 768 px trở lên.
- Chú thích ngay trên đó ghi "mobile đã có 2 mục này trong bottom sheet riêng". Thực tế ngăn "Thêm" chỉ có khối tài khoản.
- Trên điện thoại admin còn **không biết mình đang xem chi nhánh nào**.

**Cách sửa (Q1 → thanh trên cùng luôn hiện):**
- Dưới 768 px, admin có một **thanh mỏng dính ở đầu màn hình** (`sticky top-0`, cao khoảng 44 px) trên mọi trang quản trị. Thanh hiện 🏬 và ô chọn chi nhánh đang xem, đổi được ngay mà không cần mở menu.
- Chỉ `admin` mới thấy thanh này: `branch_manager` và `employee` bị khoá vào chi nhánh của mình nên không có gì để đổi, và không mất chỗ trên màn hình.
- Ô chọn trên desktop và trên thanh dùng chung một component `BranchSelect`, có `aria-label="Chi nhánh đang xem"`.
- Sửa lại chú thích sai ở `SidebarLayout.jsx`.
- Kiểm các trang có phần tử `sticky`/`fixed` riêng (ví dụ thanh lọc), để không bị thanh mới che mất.

**Kiểm:**
- E2E luồng 4 bỏ dấu `test.fail` trên điện thoại. Test phải xanh thật ở cả 2 cỡ màn hình.
- Kiểm tay trên 390 px: đổi chi nhánh ở Báo cáo, F5, rồi đổi lại.

## E3 🟡 — Quầy không có chỗ chốt đơn online
**Hiện trạng:**
- Khách đặt hàng online, trả tiền mặt tại quầy. Đơn mang `channel: 'online'`, `status: 'open'`.
- Nhân viên nhận thông báo "Đơn hàng online mới", có link tới `/retail`. Nhưng `/retail` không có chỗ nào cho đơn online.
- Lịch sử › Bán lẻ có hiện đơn "Đang mở" nhưng không có nút.
- API chốt đơn đã có: `POST /sales-orders/:id/checkout` (E2E đang gọi thẳng).
- Thêm một lỗ hổng: **nhân viên cũng không huỷ được đơn online**. `SalesOrderService.cancelOrder` chỉ nhận `channel: 'pos'`, và chỉ khách tự huỷ được qua `/my-orders/:id/cancel`. Đơn tiền mặt không có hạn, nên khách không tới lấy thì hàng bị giữ trong kho mãi.

**Cách làm (Q2 → tab "Đơn online" trong `/retail`):**
- Thêm tab **"Đơn online"** trong `/retail` (đúng nơi thông báo dẫn tới), tab này hiện cho mọi nhân viên.
- Tab liệt kê các đơn online đang mở của chi nhánh: mã đơn, giờ đặt, tên + SĐT liên hệ, ghi chú, các dòng hàng, tổng tiền (đã trừ voucher), cách trả tiền.
- Đơn **tiền mặt** có nút **"Khách đã nhận – thu tiền"**. Bấm thì mở hộp xác nhận rồi gọi checkout `cash`, sau đó hiện số hoá đơn.
- Đơn **chuyển khoản/VNPay** chỉ hiện "Chờ khách thanh toán (hạn hh:mm)", **không có nút thu**. Tiền chỉ được ghi nhận qua webhook/IPN như hiện nay.
- Danh sách tải lại khi có thông báo đơn mới (bus SSE đang có) và khi bấm làm mới.
- Không có giảm giá tay ở tab này. Voucher khách đã áp thì giữ nguyên.

**Cách làm (Q3 → có huỷ, có báo khách):**
- Thêm nút **"Huỷ đơn"** cho đơn online đang mở (cả tiền mặt lẫn chuyển khoản chưa trả). Bấm thì hỏi lý do (bắt buộc), sau đó trả hàng về kho.
- Backend: `SalesOrderService.cancelOrder` nhận thêm `channel: 'online'` khi đơn chưa có thanh toán `paid`. Hàm dùng lại `OnlineOrderService._releaseOrder` và giữ chỗ voucher được trả lại như lúc khách tự huỷ. Ghi audit `sales_order.cancelled` kèm lý do.
- Khách có tài khoản nhận một dòng trong `customer_notifications` ("Đơn #N đã bị huỷ tại quầy").

**Kiểm:**
- Unit/security cho phần backend mới:
  - Nhân viên chi nhánh khác huỷ thì nhận 404.
  - Đơn đã `paid` thì nhận 400.
  - Hàng về kho đúng số lượng.
  - Voucher được nhả.
  - Audit có lý do.
- E2E luồng 3 chốt đơn qua giao diện, bỏ lời gọi API.
- Thêm một bước: khách đặt đơn thứ hai, quầy huỷ, khách thấy "Đã huỷ".
- Kiểm tay cả laptop lẫn điện thoại.

---

## Sau cùng (mỗi nhánh)
- `npm test` backend + frontend, `npm run test:security`, `docs:build` (E3 không thêm route mới, nên collection Postman không đổi; nếu có đổi thì cập nhật collection trước).
- Chạy cả bộ E2E 12 lượt trên DB mới, 3 lượt liên tiếp, log server 0 lỗi.
- Báo cáo `71-ket-qua-eX-….md` có ảnh chụp trước/sau.

## Không làm trong kế hoạch này
- Thu tiền online thật cho đơn tiền mặt, hoàn tiền qua cổng thanh toán.
- Đổi giao diện chung của ngăn "Thêm" ngoài việc thêm ô chi nhánh.
- Cập nhật `CLAUDE.md` / `00-tien-do.md` (chờ bạn cho phép).

## Câu trả lời (26/11)
- **Q1 (E1):** Dùng thanh trên cùng luôn hiện, không đặt trong ngăn "Thêm".
- **Q2 (E3):** Tab "Đơn online" mới trong `/retail`.
- **Q3 (E3):** Có cho nhân viên huỷ (bắt buộc ghi lý do, trả hàng về kho) và báo cho khách.

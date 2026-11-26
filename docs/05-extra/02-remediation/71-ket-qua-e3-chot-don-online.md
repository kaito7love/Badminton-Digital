# Kết quả 71 · E3: tab "Đơn online" (quầy thu tiền và huỷ đơn khách đặt online)

Nhánh: `fix/ke-hoach-71-e3-chot-don-online`, cắt từ backup @ `3c78eb2`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Vấn đề
- Khách đặt hàng online, trả tiền mặt tại quầy. Nhân viên nhận thông báo "Đơn hàng online mới" dẫn tới `/retail`, nhưng ở đó không có chỗ nào cho đơn online. Lịch sử › Bán lẻ có hiện đơn "Đang mở" nhưng không có nút. Muốn chốt đơn phải gọi thẳng API.
- **Nhân viên cũng không huỷ được đơn online:** `cancelOrder` chỉ nhận đơn tại quầy. Đơn tiền mặt lại không có hạn, nên khách không tới lấy thì hàng bị giữ trong kho mãi.

## 2. Đã làm (theo câu trả lời Q2, Q3)
### Backend
| File | Thay đổi |
|---|---|
| `services/SalesOrderService.js` | `cancelOrder` nhận cả đơn `online` chưa thanh toán. Với đơn online thì **bắt buộc `reason`**, thiếu hoặc toàn khoảng trắng là 400. Dùng lại `_releaseOrder`, nên hàng về kho, hoá đơn/giao dịch chuyển khoản đang chờ bị void, voucher tự được nhả (`countUsage` chỉ đếm đơn `paid` / đang chờ trả). Nhật ký `sales_order.cancelled` ghi `{ status, channel: 'online', reason }`. Khách có tài khoản nhận thông báo **trong cùng transaction**, email (nếu có SMTP) gửi **sau commit**. Đơn tại quầy giữ nguyên hành vi cũ. `listOrders` lọc thêm theo `channel` |
| `services/NotificationService.js`, `utils/notificationMessages.js` | Thêm `notifyOrder` và loại `order.cancelled_by_staff`. Nội dung chỉ có **số đơn**: "Đơn #N đã được cửa hàng huỷ, hàng đã trả lại kệ…". Không có lý do, không tên nhân viên |
| `validations/salesOrderValidation.js`, `routes/salesOrderRoutes.js`, `controllers/salesOrderController.js` | `GET /sales-orders`: `channel` và `status` ngoài danh sách thì 400 (trước đây giá trị lạ đi thẳng vào ENUM). `POST /:id/cancel` nhận `reason` là chuỗi, tối đa 255 ký tự |
| `utils/staffNotificationMessages.js` | Ba thông báo về đơn online (mới đặt / khách huỷ / quá hạn) dẫn tới `/retail?tab=online` |
| `postman/…collection.json` → `src/docs/openapi.yaml` | Ghi `channel`/`status` cho danh sách đơn và `reason` cho huỷ đơn. `docs:build` khớp 136/136 route |

### Frontend
| File | Thay đổi |
|---|---|
| `pages/Retail/OnlineOrdersTab.jsx` (mới) | Tab **"Đơn online"**. Mỗi đơn một thẻ: số đơn, giờ đặt (giờ chi nhánh), tên + SĐT liên hệ, ghi chú, dòng hàng (kèm cỡ/màu), voucher, tổng tiền, cách trả tiền. **Đơn tiền mặt** có nút "Khách đã nhận – thu tiền", bấm thì hiện hộp xác nhận ghi rõ số tiền, xong thì toast kèm số hoá đơn. **Đơn chuyển khoản/VNPay** chỉ hiện "Chờ khách thanh toán (hạn hh:mm)", không có nút thu tay. **Huỷ đơn** mở một ô lý do ngay trong thẻ, có nhãn, nút xác nhận chỉ bật khi đã nhập. Danh sách tự làm mới mỗi 30 giây và khi quay lại cửa sổ, nhưng **không** làm mới khi nhân viên đang thu tiền hoặc đang gõ lý do |
| `pages/Retail/onlineOrdersView.js` (mới) | Logic thuần: số tiền, nút nào hiện, kiểm lý do, tóm tắt đơn, thứ tự (đơn đặt trước xếp trước) |
| `pages/Retail/RetailPage.jsx` | Thêm tab, mọi nhân viên đều thấy. Tab nằm trên URL (`?tab=online`), nên link từ thông báo mở đúng tab và F5 không nhảy về "Bán hàng" |
| `services/apiServices.js` | `salesOrderService.cancel(id, reason)` |
| `components/site/notificationView.js`, `pages/Notifications/NotificationsPage.jsx` | Chuông của khách: loại `order.*` có biểu tượng 🛍️ và dẫn tới `/orders`. Phụ đề trang Thông báo nhắc thêm đơn hàng |
| `docs/04-workflows/WF-Employee.md` §11 | Viết lại theo giao diện mới, thay cho câu "chốt bằng API" |

### Ảnh
- `71-anh/e3-don-online-dien-thoai.png`: tab trên điện thoại 390 px.
- `71-anh/e3-huy-don-ly-do.png`: ô lý do huỷ.

Không có migration: thông báo dùng bảng `customer_notifications` sẵn có (`booking_id` để trống).

## 3. Kiểm
- **Backend unit:** 1095/1095 đạt (thêm 16). Gồm huỷ đơn online (lý do được cắt khoảng trắng và vào nhật ký, báo khách trong transaction, email chạy sau commit), thiếu lý do → 400 và không đụng kho, đơn đã trả → 400, `notifyOrder`, nội dung thông báo không chứa lý do, validator. Lint sạch.
- **Test bảo mật trên MySQL thật**, file mới `online-order-staff.security.test.js`, 7/7:
  - Lọc `channel=online` chỉ ra đơn của chi nhánh mình.
  - `channel`/`status` lạ → 400.
  - Chốt tiền mặt → `paid`, sau đó huỷ → 400.
  - Huỷ có lý do: hàng về kho đúng số lượng, nhật ký có lý do, khách đọc được thông báo qua API và thông báo không chứa lý do.
  - Đơn VNPay đang chờ bị huỷ: hoá đơn `void`, giao dịch `cancelled`.
  - Thiếu lý do → 400, kho không đổi.
  - Nhân viên chi nhánh khác → **404**, khách gọi API của nhân viên → **403**.

  Bỏ tạm bản sửa backend thì 5/7 đỏ. Hai test còn xanh là phần chốt đơn và quyền, vốn đã có từ trước.
- **Cả bộ test bảo mật:** 274/275. Test đỏ là `booking-flow` (xem phát hiện **E5** bên dưới). Nó cũng đỏ y hệt trên mã cũ (worktree P2, không có E3), cùng DB, cùng giờ, nên không do E3.
- **Frontend:** `vitest run` 59 file, 731/731 đạt (thêm 12: logic, thẻ đơn render bằng `react-dom/server`, chuông khách). ESLint các file mới/sửa sạch. Có 3 cảnh báo cũ ở `PosTab`/`RetailStockTab`, tôi không đụng hai file đó.
- **E2E**, luồng 3 nay đi hoàn toàn qua giao diện:
  - Khách đặt đơn.
  - Nhân viên bấm thông báo và vào đúng `/retail?tab=online`.
  - Thẻ hiện SĐT, hàng, "Tổng 35.000đ"; thu tiền; hộp xác nhận "Đã thu 35.000đ"; toast hoá đơn; thẻ biến mất; Lịch sử ghi "Đã thanh toán".
  - Khách thấy "Hoàn thành".
  - **Đơn thứ hai:** quầy bấm Huỷ. Nút xác nhận tắt khi chưa có lý do; nhập lý do rồi huỷ thì toast, thẻ biến mất.
  - Ở `/notifications`, khách thấy "Cửa hàng đã huỷ đơn hàng", không có lý do; bấm vào thì tới `/orders`; đơn hiện "Đã huỷ".

  Kết quả chạy (server `NODE_ENV=production` ở :5184, worktree `e71d-wt`):
  | Lượt | Kết quả |
  |---|---|
  | 1–3 trên DB **mới** `bd_e2e71d_test` | 10/12. Luồng 3 đỏ ở cả hai cỡ màn hình, cùng một chỗ: **lỗi của chính test** (tìm dòng đã thanh toán trong Lịch sử theo `#id`, nhưng đơn đã trả thì cột đầu hiện số hoá đơn). Sửa test: commit `2b1587f` |
  | 1–3 chạy lại (cùng server, DB đã có dữ liệu của 3 lượt trước) | **12/12**, 12/12, 12/12 |

  Log server: **0 dòng lỗi** trong cả 6 lượt.
- **Bấm tay** (375×812, tài khoản nhân viên, đơn thật tạo qua API):
  - Bấm thông báo "Đơn #34 vừa được đặt" thì mở `/retail?tab=online`.
  - Thu tiền đơn #33 (320.000đ, 2 dòng hàng): hộp xác nhận liệt kê hàng, toast "Đã thu 320.000đ — hoá đơn BD-1-00000033".
  - Huỷ đơn #34: ô lý do tự focus, toast "Đã huỷ đơn #34, hàng đã trả về kho.", danh sách trống.
  - Qua API của khách: thông báo "Cửa hàng đã huỷ đơn hàng / Đơn #34 …", đơn #34 `cancelled`.
  - Cỡ desktop: thẻ hiện đúng "Nguyễn Thị Hoà" và ghi chú có dấu.

  Lúc đầu tên khách bị lỗi dấu, nhưng nguyên nhân là tôi tạo dữ liệu bằng `curl` trong Git Bash trên Windows (chuỗi không phải UTF-8), không phải lỗi của app. Tạo lại bằng Node thì hiển thị đúng.

**Chưa kiểm:** gửi email thật (máy này không có SMTP; phần chạy sau commit có unit test); đơn chuyển khoản VietQR (cần cấu hình ngân hàng). Phần huỷ đơn VNPay đã có test bảo mật.

## 4. Phát hiện mới (chưa sửa)
| ID | Mức | Phát hiện |
|---|---|---|
| **E5** | 🟢 | Test bảo mật `booking-flow.security.test.js` › "Vòng đời…" **đỏ khi chạy từ 23:00 tới 24:00 giờ Việt Nam**. Test chỉ thử đặt các khung **hôm nay** (22h→5h), mà sau giờ đóng cửa 23:00 mọi khung hôm nay đều đã qua. Nếu job CI `backend-security` chạy vào khung giờ đó (16:00–17:00 UTC) thì sẽ đỏ dù code không có lỗi. Sửa: khi hôm nay hết khung thì dùng ngày mai, hoặc cố định đồng hồ. Đây là lỗi của test, không phải của app |

## 5. Ảnh hưởng
- API: `GET /sales-orders` từ chối `channel`/`status` lạ (400; trước đây giá trị lạ có thể thành lỗi 500). `POST /sales-orders/:id/cancel` nay cũng huỷ được đơn online. Ai gọi huỷ đơn tại quầy như cũ (không gửi body) thì không bị ảnh hưởng.
- Không có migration, không thêm route mới.

## 6. Còn chờ bạn
- Duyệt rồi merge vào backup. Khi đó kế hoạch 71 (E1–E4) xong, chỉ còn E5 mới phát hiện.
- Môi trường kiểm còn để nguyên: :5184 (DB `bd_e2e71d_test`, worktree `e71d-wt`), DB test bảo mật `bd_e71d_sec_test`, và :5181–:5183 của E4/E2/E1. Trong DB :5184 còn đơn #35 đang mở (dùng để chụp ảnh).

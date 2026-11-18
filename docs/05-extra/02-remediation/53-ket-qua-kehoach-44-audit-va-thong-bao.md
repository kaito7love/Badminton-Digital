# 53 — Kết quả kế hoạch 44: nhật ký kiểm toán toàn hệ thống (A) và chuông thông báo nhân sự (B)

> Ngày: 18/11/2026 · Nhánh `feat/thong-bao-nhan-vien-va-audit-v2` (tách từ `backup/main-truoc-giai-doan-a`) · Kế hoạch gốc: nhánh `feat/thong-bao-nhan-vien-va-audit` (commit `7a36f93`, trạng thái "chờ duyệt"). **Chưa merge, chưa push.** Các câu hỏi Q1–Q10 của kế hoạch chưa được trả lời từng câu; tôi dùng đúng các **gợi ý mặc định** trong kế hoạch vì bạn bảo "làm luôn kế hoạch 44" — nếu có câu muốn khác, nói để sửa.

## Đã làm (phần A)
- **Migration `20261118100003`**: `activity_logs` thêm `ip` (45), `user_agent` (255), `outcome` (`success`/`failure`, mặc định `success`) + 3 chỉ mục (`created_at`; `user_id,created_at`; `action,created_at`). Có `down`.
- **IP + thiết bị cho MỌI dòng nhật ký** mà không sửa 55 chỗ gọi: `requestContextMiddleware` đặt bối cảnh request vào `AsyncLocalStorage` (`utils/requestContext.js`), `AuditService.record` đọc lại. IPv4 ánh xạ (`::ffff:1.2.3.4`) rút về IPv4. Ngoài request (vòng quét nền) thì để trống.
- **Sự kiện mới**: `auth.login_succeeded`, `auth.login_failed` (định danh đã **che** `091***344`, lý do `bad_credentials`/`disabled`, **chống tràn** 1 dòng/phút/(định danh, IP, lý do)), `auth.logout`, `auth.password_changed`, `auth.password_reset_requested`, `auth.password_reset_completed`, `setting.updated` (giá trị cũ → mới, qua `redact`), `audit.exported`. Ghi từ `authController`/`settingController` bằng `AuditService.recordSafe` (nuốt lỗi) nên **không sửa `AuthService`** và ghi nhật ký hỏng không làm hỏng đăng nhập.
- **API chỉ admin, không cần chi nhánh**: `GET /audit/logs` (lọc chi nhánh, người, vai trò, nhóm/nhiều action, đối tượng, kết quả, IP, requestId, tìm theo email/tên, khoảng ngày; `limit ≤ 100`), `/audit/logs/:id` (kèm các dòng cùng `requestId`), `/audit/facets`, `/audit/summary` (24 giờ), `/audit/export` (CSV UTF-8 BOM, tối đa 50.000 dòng, đọc theo lô, ô bắt đầu `= + - @` được vô hiệu, tự ghi `audit.exported`). Validator chặn tham số sai (400).
- **Quyền xem IP**: `GET /activity-logs` (quản lý chi nhánh) và `/employees/:id/activity-logs` **loại `ip`/`userAgent`**.
- **Giao diện `/audit`** (admin; menu "Nhật Ký Hệ Thống" nhóm Quản lý): thẻ tóm tắt 24 giờ, bộ lọc, bảng, ngăn chi tiết (so sánh cũ → mới, các dòng cùng mã request, nút "Lọc theo mã này"), nút Xuất CSV. Logic thuần ở `pages/Audit/auditView.js`.
- Postman thư mục `26 · Audit`, `npm run docs:build` khớp 123 route.

## Bằng chứng
- `npm test` backend **911/911** (62 suite; thêm `auditHelpers.test.js` 24 case), lint backend 0 lỗi.
- `npm run test:security` trên DB thử `bd_b2_test`: **185/185** (thêm `audit.security.test.js` 42 case: ghi đúng sự kiện, định danh che và không lộ mật khẩu, chống tràn, `setting.updated` cũ→mới, 401/403 cho không token/khách/nhân viên/quản lý ở cả 5 route, admin thấy nhiều chi nhánh, mọi bộ lọc, 400 cho tham số sai, chuỗi giống SQL không phá truy vấn, CSV BOM + vô hiệu công thức + `audit.exported`, không có route sửa/xoá, quản lý không thấy IP).
- Frontend: Vitest 557/557 (thêm `auditView.test.js` 10), lint 0 lỗi, build OK.
- Chrome thật (admin, `bd_b2_test`): [53-anh/audit-1-tong-quan.png](53-anh/audit-1-tong-quan.png), [audit-2-loc-xac-thuc-that-bai.png](53-anh/audit-2-loc-xac-thuc-that-bai.png) (lọc Xác thực + Thất bại → chỉ còn dòng `auth.login_failed`), [audit-3-chi-tiet.png](53-anh/audit-3-chi-tiet.png) (ngăn chi tiết: định danh `091***344`, IP, thiết bị, mã request), [audit-4-dien-thoai.png](53-anh/audit-4-dien-thoai.png) (390 px, không tràn ngang). Log đo: [53-anh/audit-log.json](53-anh/audit-log.json); kịch bản: `53-anh/chup-audit.js`.

## Chưa làm / hạn chế
- **Chưa có chủ đề `employee.role_changed`** (đổi vai trò nhân viên vẫn là `employee.updated`) và chưa có `auth.session_revoked` — kế hoạch gốc liệt kê hai mục này, tôi chưa làm.
- **`auth.login_succeeded` không có `branchId`** (đăng nhập chưa gắn chi nhánh) nên lọc theo chi nhánh không thấy các dòng `auth.*`.
- Chống tràn đăng nhập thất bại dùng bộ nhớ trong tiến trình: nếu chạy nhiều instance thì mỗi instance giới hạn riêng.
- Xuất CSV chưa kiểm với 50.000 dòng thật (chỉ kiểm logic lô + trần bằng đọc mã; test chạy trên vài trăm dòng).
- Chưa chụp giao diện sáng. Chưa có chính sách lưu/xoá nhật ký (Q7: giữ vĩnh viễn).
- Ghi nhật ký **chưa nằm trong transaction** cho các sự kiện auth/setting (khác các thao tác nghiệp vụ cũ): nếu DB lỗi đúng lúc đó thì mất dòng nhật ký mà thao tác vẫn thành công.

---

# Phần B — chuông thông báo cho admin / quản lý / nhân viên

## Đã làm
- **Không có bảng thông báo thứ hai** (Q2): thông báo nhân sự là *lát cắt của `activity_logs`* theo vai trò + chi nhánh, cộng mốc "đã xem" riêng từng người `users.notifications_seen_log_id` (migration `20261118100004`, có `down`). Bảng "ai thấy gì" nằm **một chỗ** ở `utils/staffNotificationRules.js`: mọi vai thấy đặt/huỷ sân do **khách** làm, lịch tự huỷ, đơn online, khách huỷ đơn, đơn quá hạn, chuyển khoản được xác nhận; quản lý + admin thêm hoá đơn huỷ, giảm giá tay, điều chỉnh kho, thêm/sửa/xoá nhân viên; **chỉ admin** thêm webhook bị từ chối, đổi cài đặt, đặt lại mật khẩu và gộp "đăng nhập thất bại dồn dập" (≥ 5 dòng trong 10 phút → một thông báo).
- Người gây ra sự kiện **không** nhận thông báo của chính mình; quản lý/nhân viên chỉ thấy chi nhánh mình, admin xem gộp; chỉ xét 14 ngày/300 sự kiện gần nhất.
- API `GET /inbox` (`limit` ≤ 50, `group`, `unread`) và `PUT /inbox/read` (mốc chỉ tiến, không lùi); khách → 403. Postman thư mục `27 · Inbox`, `docs:build` khớp 125 route.
- Nội dung dựng bởi hàm thuần `utils/staffNotificationMessages.js` — chỉ tên sân/ngày/giờ/mã đơn, không IP/thiết bị/giá trị cài đặt.
- Giao diện: chuông 🔔 + chấm đỏ trong khối "Tài khoản" của `SidebarLayout` (bảng thả xuống qua portal, tự mở lên/xuống cho vừa khung nhìn), trang `/inbox` (lọc nhóm, "Chỉ chưa đọc", "Đánh dấu đã đọc hết"), mục "Thông Báo" ở nhóm Tổng quan cho mọi vai nhân sự. Hỏi lại mỗi 30 giây khi tab hiện, khi quay lại tab, sau mỗi lần đổi trang.

## Bằng chứng
- `npm test` backend **943/943** (63 suite; thêm `staffNotificationRules.test.js` 31 case, gồm test **khoá tên action**: mỗi action trong bảng phải có thật trong `src/` — đổi tên action thì đỏ), lint backend 0 lỗi.
- `npm run test:security` trên `bd_b2_test`: **199/199** (thêm `inbox.security.test.js` 14 case: 401/403, tham số sai 400, cô lập chi nhánh, admin gộp, hoá đơn huỷ chỉ quản lý+admin, bảo mật chỉ admin, khách đặt vs nhân viên đặt hộ, không tự nhận thông báo của mình, gộp đăng nhập dồn dập, bỏ sự kiện > 14 ngày, mốc đã xem riêng từng người và không lùi).
- Frontend: Vitest **562/562** (thêm `inboxView.test.js` 5), lint 0 lỗi, build OK.
- Chrome thật, luồng đầy đủ: khách đặt sân qua API → nhân viên chi nhánh 1 thấy chấm đỏ "1" → mở chuông thấy "Khách đặt sân mới · Sân số 1 · 23/11/2026 · 07:00–08:00 đang chờ xác nhận" → `/inbox` → "Đánh dấu đã đọc hết" → chấm đỏ biến mất, nút bị khoá. Ảnh: [53-anh/inbox-1-chuong-co-cham-do.png](53-anh/inbox-1-chuong-co-cham-do.png), [inbox-2-bang-tha-xuong.png](53-anh/inbox-2-bang-tha-xuong.png), [inbox-3-trang-inbox.png](53-anh/inbox-3-trang-inbox.png), [inbox-4-da-doc-het.png](53-anh/inbox-4-da-doc-het.png), [inbox-5-admin-bao-mat.png](53-anh/inbox-5-admin-bao-mat.png) (admin lọc Bảo mật: "Đăng nhập thất bại dồn dập" + "Cài đặt hệ thống đã đổi"), [inbox-6-dien-thoai.png](53-anh/inbox-6-dien-thoai.png) (390 px, không tràn). Log đo [inbox-log.json](53-anh/inbox-log.json), kịch bản `53-anh/chup-inbox.js`.
- Lỗi tôi tự bắt được khi chụp: bảng thả xuống ban đầu mở LÊN từ chuông nằm ở góc trên nên bị cắt khỏi màn hình; đã sửa (mở xuống khi chuông ở nửa trên) và chụp lại.

## Chưa làm / hạn chế (phần B)
- **Không có tín hiệu SSE `inbox:changed`** (Q8 mặc định "cả hai"): chỉ polling 30 giây, nên chuông trễ tối đa 30 giây.
- **Không có thông báo "sắp hết hàng"** (bảng Q1 có dòng này): hệ thống hiện không ghi sự kiện nào khi tồn kho chạm ngưỡng nên không có gì để cắt ra.
- **Chuông chưa có trên thanh trên điện thoại**: trên điện thoại chuông nằm trong ngăn "Thêm" (khối Tài khoản); trang `/inbox` có trong thanh dưới ở nhóm Tổng quan.
- Số chưa đọc chỉ tính trong 300 sự kiện/14 ngày gần nhất (hộp thư gần đây, không phải kho lưu trữ); thông báo "đăng nhập dồn dập" gộp mọi tài khoản/IP chứ chưa tách theo từng tài khoản hoặc IP như kế hoạch gốc.
- `payment.discount_applied`, `invoice.voided`… tôi dựng nội dung từ vài trường đoán theo mã (`reason`, `discount`, `total`); nếu dòng nhật ký thật thiếu các trường đó thì chỉ hiện câu chung, không lỗi (đã có test).
- Chưa chụp giao diện sáng; chưa kiểm hai nhân viên cùng mở chuông một lúc.
- **Lệnh merge:** nhánh này tách từ backup *trước* B2 nên `authController.js` và `server.js` có thể xung đột nhẹ với nhánh B2/B3 khi merge; migration của B3 (`20261118100001`), B2 (`…100002`) và 44 (`…100003`, `…100004`) đã đánh số liền nhau không trùng.

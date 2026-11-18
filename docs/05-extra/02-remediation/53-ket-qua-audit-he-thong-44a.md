# 53 — Kết quả kế hoạch 44, phần A: nhật ký kiểm toán toàn hệ thống (admin)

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
- Phần B (thông báo nhân viên) chưa làm — xem báo cáo tiếp theo.

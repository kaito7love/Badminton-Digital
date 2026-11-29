# Kết quả kiểm thử lại toàn bộ hệ thống — nhánh `backup/main-truoc-giai-doan-a`

**Ngày 2026-11-24 · mã được kiểm: `75b8d71`** (đỉnh `backup/main-truoc-giai-doan-a`, gồm giai đoạn A–D và kế hoạch 44–63)
**Chỉ kiểm, không sửa code.** Không đụng `main`, không đụng DB dev / server đang chạy của bạn, không push.

---

## 1. Tóm tắt một trang

| Câu hỏi | Trả lời |
|---|---|
| Bộ test tự động có xanh không? | **Có, toàn bộ: 2.423 / 2.423 test đạt** (backend 1.059 · bảo mật 262 · frontend 655 · service thi đấu 447) |
| Lint, build, tài liệu API? | ESLint 0 lỗi (frontend còn 21 cảnh báo cũ) · build OK · `docs:build` khớp 1–1 **136 route** · kiểm ranh giới app ↔ service OK |
| Chạy thật trên trình duyệt? | **180 lượt mở trang** (5 vai × laptop + điện thoại): **0 lỗi 5xx, 0 lỗi mạng, 0 lỗi JS, 0 tràn ngang**, chặn quyền đúng 11/11 |
| Luồng nghiệp vụ xuyên vai trò? | **24 kịch bản API + 6 kịch bản bấm thật**: tất cả đạt (1 ghi chú) |
| Tìm được lỗi gì? | **1 lỗi chức năng 🟠** (Sơ đồ mặt bằng hỏng với *quản lý chi nhánh*), **1 nhóm lỗ hổng thư viện 🟡** (có bản vá, không phá vỡ), **1 điểm nhỏ 🟢** |
| Chưa kiểm được gì? | newman (chưa cài), k6, đường Docker/nginx, cổng thanh toán/SMTP/Sentry thật — xem §6 |

---

## 2. Cách làm

- **Worktree riêng** ở đúng commit `75b8d71`, `npm ci` sạch cho `backend/`, `frontend/`, `services/competition-service/`.
- **DB tạm, tạo mới hoàn toàn:** `bd_full_test` (49 migration + 7 seeder, cho bộ bảo mật), `bd_full_walk` + `comp_full_walk` (ngăn xếp đi thật), `comp_full_svc_test` (bộ integration của service).
- **Ngăn xếp đi thật** giống bản Render: backend `:5095` chạy `NODE_ENV=production`, **phục vụ luôn bản build frontend** (cùng origin), **bật tích hợp thi đấu** với service `:5195` (dữ liệu demo của service), cổng thanh toán **tắt** như cấu hình hiện tại.
- **Chrome headless** điều khiển qua CDP, laptop 1366×768 và điện thoại 390×844, đăng nhập bằng tài khoản demo.

---

## 3. Bộ test tự động

| Bộ | Kết quả | Ghi chú |
|---|---|---|
| Backend Jest (`npm test`) | **72 suite · 1.059 / 1.059** | |
| Bảo mật (`npm run test:security`, DB mới `bd_full_test`) | **13 suite · 262 / 262** | IDOR, chéo chi nhánh, phiên/thiết bị, header, mật khẩu, luồng đặt sân |
| Frontend Vitest | **52 file · 655 / 655** | |
| Service thi đấu (`npm test`, unit + integration, in-band) | **29 suite · 447 / 447** | 24,7 phút trên MySQL máy này (chậm như các lần trước, không phải lỗi) |
| ESLint | backend 0 · service 0 · frontend **0 lỗi / 21 cảnh báo** (cũ) | |
| `vite build` | OK | bundle chính 477 kB (gzip 161 kB) |
| `npm run docs:build` | **khớp 136 route**, không đổi file YAML đã commit | |
| `check-boundaries` (service) | OK — 128 file service, 246 file app chính | |

---

## 4. Chạy thật trên trình duyệt

### 4.1 Quét mọi trang theo vai trò — 180 lượt

| Vai | Trang đã mở (mỗi trang 2 cỡ màn hình) |
|---|---|
| Khách vãng lai | `/`, `/dat-san`, `/shop`, `/shop/:id`, `/thi-dau`, giải + buổi giao lưu công khai, `/rankings`, `/players/:id`, `/cart`, đăng nhập/đăng ký/quên mật khẩu, `/thanh-toan/vnpay`, trang không tồn tại, 2 trang cần đăng nhập |
| Khách | `/`, `/dat-san`, `/my-bookings`, `/notifications`, `/account`, `/orders`, `/cart`, `/checkout`, `/shop`, `/thi-dau`, `/my-tournaments`, `/my-rating` (+ tự chấm, hồ sơ), 2 trang nhân viên |
| Nhân viên CN1 | `/inbox`, `/courts`, `/bookings`, `/accessories`, `/retail`, `/customers`, `/history`, 5 trang thi đấu + 3 trang chi tiết, 4 trang không được phép |
| Quản lý CN2 | `/dashboard`, `/inbox`, `/courts`, `/courts/layout`, `/bookings`, `/accessories`, `/retail`, `/customers`, `/employees`, `/reports`, `/history`, `/activity-log`, 3 trang thi đấu, `/audit`, `/settings` |
| Admin | như quản lý + `/audit`, `/settings`, tạo giải mới, danh sách người chơi/giao lưu |

| Kiểm | Kết quả |
|---|---|
| API trả 5xx / lỗi mạng | **0 / 0** |
| Ngoại lệ JavaScript, màn hình lỗi (error boundary) | **0 / 0** |
| Tràn ngang trên điện thoại 390 px | **0** |
| Chặn quyền theo đường dẫn | **11/11 đúng**: khách vãng lai → `/login`; khách vào trang nhân viên → `/my-bookings`; nhân viên vào `/reports`, `/audit`, `/settings` → `/courts`; quản lý vào `/audit`, `/settings` → `/dashboard` |
| API 4xx | chỉ 1 chỗ: `/players/:id` của khách vãng lai (xem **T3**) |
| Tốc độ | mọi trang đo lại 0,1–0,45 s; một lần 49 s trong lúc bộ integration của service chiếm MySQL — đo lại 0,4 s, không phải lỗi |

### 4.2 Kịch bản nghiệp vụ xuyên vai trò (API thật + đối chiếu DB) — 24 ca

| Mã | Kịch bản | KQ |
|---|---|---|
| A1–A9 | Khách đặt sân → **hộp thông báo nhân viên** có "Khách đặt sân mới" → nhân viên duyệt → **khách nhận thông báo** → đổi lịch (khách nhận "đã được đổi") → mở sân từ lịch → gọi 2 cầu (kho 145→143) → thanh toán: hoá đơn **110.000đ = 60.000 tiền sân + 50.000 phụ kiện**, lịch `completed` → báo cáo doanh thu tăng đúng 110.000 → **/audit gộp mọi chi nhánh** thấy đủ 6 hành động của chuỗi → PDF hoá đơn → nhân viên huỷ hoá đơn **403**, admin huỷ **200**, doanh thu về đúng mức cũ | ✅ 10/10 |
| B1 | Mở sân khách vãng lai; giảm giá không lý do **400**, vượt trần nhân viên **403**, chuyển khoản khi cổng tắt **400**, giảm 5% có lý do **201** (giảm 3.000đ) | ✅ |
| C1–C2 | POS bán 2 món (kho 7→5); đơn huỷ trước khi trả không trừ kho | ✅ |
| D1–D2 | Đơn online tiền mặt giữ kho (33→32), nhân viên có thông báo đơn mới, khách huỷ → kho trả lại 33; chuyển khoản / VNPay khi cổng tắt → **400 `PAYMENT_UNAVAILABLE`** | ✅ |
| E1–E2 | Quản lý nhập 5 cầu → tồn +5; nhân viên điều chỉnh kho được (đúng phân quyền hiện tại) | ✅ + ℹ️ |
| F1 | Quản lý tạo nhân viên → đăng nhập được → không xoá được admin → xoá → không đăng nhập được nữa | ✅ |
| G1 | Lưu chính sách 200; sai kiểu **400**; giờ đóng trước giờ mở **400**; quản lý sửa cài đặt **403**; có dòng `setting.updated` | ✅ |
| G2 | Đăng nhập sai được ghi `auth.login_failed` (**định danh đã che, không lộ mật khẩu**); xuất CSV 200 có BOM; quản lý/nhân viên gọi `/audit` **403** | ✅ |
| G3 | Khách thấy ≥ 2 thiết bị; "đăng xuất thiết bị khác" → token kia **401 ngay**, token này vẫn sống | ✅ |
| H1 | 6 báo cáo + Excel (`PK`) + PDF (`%PDF`) đều 200; nhân viên xem báo cáo **403** | ✅ |
| I1–I2 | Thi đấu qua cổng: trạng thái bật; trang công khai 200; khách đăng ký **buổi giao lưu rồi huỷ** thành công; đăng ký giải khi chưa chấm trình → **422 `NEEDS_ASSESSMENT`**; phân quyền duyệt chấm trình (nhân viên 403, quản lý 200), khách gọi API nhân viên 403, chưa đăng nhập `/me` 401 | ✅ |

### 4.3 Bấm thật bằng chuột — 6 ca

| Mã | Kịch bản | KQ |
|---|---|---|
| U1 | Khách vãng lai chọn ô 14:00 ngày mai → "Đăng nhập để đặt" → đăng nhập → quay lại **đúng ô đó** trong hộp xác nhận → đặt: POST 201, lịch `pending` | ✅ |
| U2 | Nhân viên: `/inbox` có "Khách đặt sân mới"; `/bookings` bấm **✅ Duyệt** → PUT 200, lịch `confirmed` | ✅ |
| U3 | Khách: chuông có chấm, bảng thả xuống "Lịch đặt sân đã được xác nhận · 14:00–15:00" | ✅ |
| U4 | Admin: `/audit` liệt kê hành động thật (có IP, thiết bị, kết quả), `/settings` hiện các thẻ chính sách | ✅ |
| U5 | Điện thoại: chọn ô, thanh tóm tắt, hộp xác nhận nằm gọn 390 px, không cuộn ngang | ✅ |
| U0 | Cả phiên: 0 lỗi console, 0 ngoại lệ JS | ✅ |

---

## 5. Phát hiện

### T1 🟠 — "Sơ Đồ Mặt Bằng" không dùng được với tài khoản **quản lý chi nhánh**
- **Tái hiện:** đăng nhập `manager.q3@badminton.com` → menu **Sơ Đồ Mặt Bằng** (`/courts/layout`) → trang kẹt mãi ở "⏳ Đang tải sơ đồ…" (laptop lẫn điện thoại). Rời trang thì trình duyệt còn hỏi **"Rời trang? Thay đổi chưa lưu"** dù chưa sửa gì. Với **admin** trang chạy bình thường.
- **Nguyên nhân (đã đọc mã):** `CourtLayoutPage.jsx` chỉ tải khi có `selectedBranchId` (`if (!selectedBranchId) return undefined;`), mà `BranchContext` **chỉ đặt giá trị này cho admin** → với quản lý, `loading` không bao giờ hết. Trong lúc đó `dirty` so trạng thái mặc định với ảnh chụp rỗng `''` nên luôn `true` → gắn `beforeunload`.
- **Có từ:** commit `45aab46` (2026-08-26, lúc thêm trang). Các trang khác cùng loại đã có dự phòng `selectedBranchId || user.employee.branchId` (`SessionsPage`, `TournamentFormPage`, `PosTab`) — riêng trang này thiếu.
- **Gợi ý sửa (chưa làm):** dùng `selectedBranchId || user?.employee?.branchId`; và chỉ coi là "chưa lưu" sau khi đã tải xong (`savedSnapshotRef` khác rỗng). Thêm test render cho vai quản lý.

![Quản lý kẹt ở Đang tải sơ đồ](64-anh/manager_courts-layout_laptop.png)
![Admin cùng trang, chạy bình thường](64-anh/admin_courts-layout_phone.png)

### T2 🟡 — Lỗ hổng thư viện mới công bố (có bản vá, không phá vỡ)
| Gói | Ở đâu | Mức | Ảnh hưởng thật |
|---|---|---|---|
| `body-parser` < 1.20.9 (qua `express` 4.22.3) | backend + service | **high** | DoS bằng body nén có byte thừa — `express.json()` mặc định nhận gzip, nên **có liên quan** tới API công khai |
| `multer` 2.0–2.4 (qua `express-openapi-validator`) | service | high | chỉ khi có route nhận `multipart` — service hiện không dùng upload |
| `follow-redirects` 1.16.0–1.16.1 (qua `axios`) | frontend | high | chỉ ảnh hưởng chạy trên **Node**, không ảnh hưởng bản trình duyệt |
| `nodemailer` ≤ 10.1.3, `qs`, `fast-uri`, `uuid`, `glob`, `minimatch` | rải rác | moderate | `nodemailer`: lỗi tách địa chỉ email — app chỉ gửi tới email của chính khách; còn lại là công cụ dev hoặc đã chấp nhận ở vòng bảo mật |
- **Gợi ý:** `npm audit fix` (không `--force`) ở cả 3 nơi rồi chạy lại bộ test; `react-router` 7 (cần `--force`, phá vỡ) vẫn để sau như đã chấp nhận.

### T3 🟢 — Hồ sơ người chơi công khai gọi 2 API cần đăng nhập
- Khách vãng lai mở `/players/:id`: trang hiện đúng (tên rút gọn, điểm, xếp hạng), nhưng gọi `…/players/:id/stats` và `…/matches` → **401**, để lại 2 dòng đỏ trong console. Gợi ý: không gọi hai API này khi chưa đăng nhập.

![Hồ sơ công khai vẫn hiện đúng](64-anh/guest_players_laptop.png)

### Ghi chú (không phải lỗi)
- Nhân viên được tự điều chỉnh kho (`adjustment_in`) — đúng với phân quyền hiện tại (quản lý nhận thông báo theo kế hoạch 44).
- Một lần tải trang 49 s chỉ xảy ra khi bộ integration của service đang chạy song song trên cùng MySQL; đo lại mọi trang 0,1–0,45 s.

---

## 6. Chưa kiểm trong đợt này
- **Postman/newman**: máy chưa cài `newman` (cần tải gói về — chưa làm khi chưa hỏi bạn). Phạm vi route đã được bộ bảo mật + kịch bản §4.2 phủ.
- **k6** (tải), **đường Docker compose + nginx**, **nhiều instance** — đã đo ở kế hoạch 46/55/63, không chạy lại.
- **Cổng thanh toán VNPay/chuyển khoản, SMTP, Sentry thật** — đang tắt theo cấu hình; chỉ kiểm hành vi "khoá khi tắt".
- Email nhắc lịch thật, giải đôi trả phí — như các báo cáo 51/63 đã ghi.

---

## 7. Ảnh chụp

| Ảnh | Nội dung |
|---|---|
| ![](64-anh/guest_home_laptop.png) | Trang chủ — khách vãng lai |
| ![](64-anh/guest_dat-san_phone.png) | `/dat-san` — điện thoại |
| ![](64-anh/guest_thi-dau_laptop.png) | `/thi-dau` công khai |
| ![](64-anh/u1-1-chon-o.png) | **U1** Chọn ô 14:00 ngày mai |
| ![](64-anh/u1-2-khoi-phuc-hop-xac-nhan.png) | **U1** Sau đăng nhập: khôi phục đúng ô trong hộp xác nhận |
| ![](64-anh/u1-3-sau-khi-dat.png) | **U1** Đặt xong → Lịch của tôi |
| ![](64-anh/customer_my-bookings_laptop.png) | Khách — Lịch của tôi |
| ![](64-anh/customer_notifications_phone.png) | Khách — Thông báo (điện thoại) |
| ![](64-anh/customer_account_laptop.png) | Khách — Tài khoản + thiết bị |
| ![](64-anh/customer_my-tournaments_laptop.png) | Khách — Giải của tôi |
| ![](64-anh/u2-1-hop-thong-bao-nhan-vien.png) | **U2** Nhân viên — hộp thông báo |
| ![](64-anh/u2-2-sau-khi-duyet.png) | **U2** Nhân viên — sau khi bấm Duyệt |
| ![](64-anh/u3-chuong-khach.png) | **U3** Chuông của khách |
| ![](64-anh/employee_inbox_laptop.png) | Nhân viên — Thông báo (hộp thư nhân sự) |
| ![](64-anh/employee_courts_laptop.png) | Nhân viên — Quản lý sân |
| ![](64-anh/employee_bookings_phone.png) | Nhân viên — Đặt sân (điện thoại) |
| ![](64-anh/employee_retail_laptop.png) | Nhân viên — Bán lẻ |
| ![](64-anh/manager_dashboard_laptop.png) | Quản lý — Dashboard |
| ![](64-anh/manager_reports_laptop.png) | Quản lý — Báo cáo |
| ![](64-anh/manager_activity-log_laptop.png) | Quản lý — Nhật ký hoạt động |
| ![](64-anh/u4-1-audit.png) | **U4** Admin — Nhật ký hệ thống |
| ![](64-anh/u4-2-cai-dat.png) | **U4** Admin — Cài đặt chính sách |
| ![](64-anh/admin_competition_laptop.png) | Admin — Thi đấu |
| ![](64-anh/admin_employees_phone.png) | Admin — Nhân viên (điện thoại) |
| ![](64-anh/u5-1-dien-thoai-chon-o.png) | **U5** Điện thoại — chọn ô |
| ![](64-anh/u5-2-dien-thoai-xac-nhan.png) | **U5** Điện thoại — hộp xác nhận |

---

## 8. Môi trường tạm còn lại
Backend `:5095` + service thi đấu `:5195` (DB `bd_full_walk`, `comp_full_walk`), DB `bd_full_test`, `comp_full_svc_test`, worktree trong thư mục tạm của phiên — **đang giữ để bạn xem**, dọn khi bạn bảo. Các server khác đang chạy trên máy (`:5000`, `:5010`, `:5071`…) **không bị đụng tới**.

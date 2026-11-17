# 47 — Review dự án dưới góc nhìn PM

> Ngày review: 18/11/2026 · Nhánh: `main` @ `3b136ca` · Trạng thái: **chờ chủ dự án duyệt** — chưa sửa gì trong code.
>
> Mục đích: chấm điểm nghiêm túc những gì đã làm được, chỉ ra điểm cần cải thiện, và đề xuất thứ tự xử lý. Mọi con số dưới đây đều lấy từ repo hoặc từ lần chạy test thật ngày 18/11, không ước lượng.

---

## 1. Tóm tắt điều hành

| | |
|---|---|
| **Tổng điểm** | **7.4 / 10** |
| **Một câu** | Portfolio rất mạnh về kỹ thuật (đặc biệt bảo mật và kiến trúc), nhưng **chưa sẵn sàng cho khách thật**; điểm trừ đến từ **quản lý phạm vi và vệ sinh quy trình**, không phải năng lực code. |
| **Việc phải làm ngay** | Làm CI xanh ổn định (4 test chập chờn), thêm linter, dọn nhánh và tài liệu tiến độ. |
| **Đề xuất chiến lược** | Đóng băng phần Thi đấu; dồn sức cho lõi kinh doanh của quán sân (đăng nhập nhiều thiết bị, nhắc lịch, thanh toán online thật). |

---

## 2. Số liệu thu thập

### 2.1 Quy mô

| Khối | Số file JS/JSX/TS | Số dòng |
|---|---:|---:|
| `backend/src` | 213 | ~20 700 |
| `frontend/src` | 239 | ~29 300 |
| `services/competition-service` | 165 | ~18 600 |
| **Tổng** | **617** | **~68 600** |

- 44 file route, 32 model, 25 migration (backend).
- 282 commit từ 19/05/2026 đến 19/10/2026. Phân bố: 05/2026: 1 · 08: 95 · 09: 29 · 10: 157. **Không có commit nào trên `main` từ 19/10 đến nay (~1 tháng).**
- 86 nhánh local, trong đó **69 nhánh đã merge vào `main` nhưng chưa xoá**.

### 2.2 Kết quả chạy test (18/11/2026, máy local)

| Bộ test | Kết quả | Ghi chú |
|---|---|---|
| Backend Jest (`npm test`, 68 file) | **884 / 888 pass — 4 FAIL** | Cả 4 nằm trong `tests/competitionGateway.test.js` (rate limit `/public/*`, SSE chuyển mảnh, SSE không token → 401). |
| Chạy riêng `competitionGateway.test.js` | 41 / 41 pass | → **test chập chờn** (phụ thuộc thời gian/tài nguyên khi chạy song song), không phải lỗi logic. |
| Frontend Vitest (43 file) | 547 / 547 pass | |
| Competition service (28 file) | chưa chạy lần này | cần MySQL; CI có chạy. |
| `npm run test:security` | chưa chạy lần này | cần DB test đã migrate + seed. |

Không xem được trạng thái CI trên GitHub (máy không có `gh`). Vì CI chạy đúng `npm test` của backend, nhiều khả năng CI trên `main` **đỏ hoặc lúc xanh lúc đỏ** — cần chủ dự án xác nhận trên tab Actions.

### 2.3 Các tín hiệu khác

| Kiểm tra | Kết quả |
|---|---|
| ESLint/Prettier | **Không có** cấu hình ở cả backend lẫn frontend. |
| Đo coverage | Không có trong CI. |
| Error tracking (Sentry…) | Không có. |
| Log có cấu trúc | Backend: `console` ra stdout. Service thi đấu: `pino`. |
| `alert()` trong giao diện | **15 trang** còn dùng: Accessories (4 tab), Cart, Courts, Customers, Employees, OrderDetail, Reports/Overview, Retail (4 tab), Settings. Trong đó **`CartPage` và `OrderDetailPage` là trang phía khách**. |
| Refresh token | Mỗi tài khoản chỉ lưu **một** refresh token (`AuthService.js:97` ghi đè khi đăng nhập) → đăng nhập máy B đá máy A. |
| Tài liệu tiến độ | `docs/02-progress/ProjectProgress.md` vẫn ghi **Phase 6 ⏳ TODO**, trong khi CI, Docker, deploy, k6 đã xong. |
| Kế hoạch dở dang | Kế hoạch 46 (k6 lưới ngày `/dat-san` + thông báo) nằm trên nhánh `test/k6-availability-day`, 3 commit chưa merge, dừng ở "đo xong một nửa" từ 24/10. |
| Đánh số kế hoạch | Có 43, 45, 46 — **không có 44**. |

---

## 3. Bảng điểm

| # | Hạng mục | Trọng số | Điểm | Điểm × trọng số |
|---|---|---:|---:|---:|
| 1 | Phạm vi chức năng | 20% | 8.5 | 1.70 |
| 2 | Kiến trúc & chất lượng code | 15% | 8.0 | 1.20 |
| 3 | Bảo mật | 15% | 8.5 | 1.275 |
| 4 | Kiểm thử & CI | 15% | 7.0 | 1.05 |
| 5 | Tài liệu | 10% | 7.0 | 0.70 |
| 6 | Quy trình & quản lý phạm vi | 10% | 5.5 | 0.55 |
| 7 | Sẵn sàng vận hành thật | 10% | 5.0 | 0.50 |
| 8 | UX & độ hoàn thiện | 5% | 7.0 | 0.35 |
| | **Tổng** | 100% | | **7.33 ≈ 7.4** |

### Lý do chấm từng hạng mục

1. **Phạm vi chức năng — 8.5.** Đặt sân, mở/đóng/chuyển sân, POS, kho, voucher, đơn online, đa chi nhánh, thông báo khách, realtime SSE, cả một hệ thống thi đấu có rating. Rộng hơn hẳn đồ án thông thường. Trừ điểm vì thiếu vài thứ lõi của quán sân (mục 5.2).
2. **Kiến trúc — 8.0.** Phân lớp routes → controllers → services → models nhất quán; quy tắc nghiệp vụ nằm ở hàm thuần có test; service thi đấu tách bằng gateway + token ES256 + outbox/inbox HMAC + `check-boundaries`. Trừ điểm: không linter, job nền chạy bằng `setInterval` trong tiến trình web (không scale ngang được).
3. **Bảo mật — 8.5.** Refresh token xoay vòng có grace window, `token_version` thu hồi tức thì, webhook fail-closed, CSP/HSTS, chống IDOR và chéo chi nhánh, máy chủ từ chối khởi động khi cấu hình nguy hiểm, có đợt pentest kèm báo cáo (33, 38). Trừ điểm: chưa có OTP xác minh số điện thoại.
4. **Kiểm thử & CI — 7.0.** ~1 480+ test, có test bảo mật, có fixture thật, Actions ghim SHA, CI build cả image Docker. Trừ nặng vì **`main` không xanh ổn định** và không đo coverage.
5. **Tài liệu — 7.0.** Rất nhiều và chi tiết (SRS 1.2, UseCase, DB, API sinh tự động, Architecture, TestPlan, chuỗi kế hoạch–kết quả có ảnh). Trừ điểm: tài liệu tiến độ chính thức sai trạng thái, nhiều nguồn tiến độ chồng nhau (`ProjectProgress.md`, `00-tien-do.md` ~945 dòng, README).
6. **Quy trình — 5.5.** Vòng kế hoạch → duyệt → kiểm thử thật → báo cáo là điểm cộng. Nhưng: 69 nhánh đã merge không xoá, kế hoạch 46 bỏ dở, đánh số nhảy, phạm vi phình sang Thi đấu trong khi lõi còn thiếu.
7. **Vận hành thật — 5.0.** Có deploy công khai, `/health` kèm mã commit, reset demo hằng đêm. Nhưng chưa có error tracking, log có cấu trúc ở backend, kế hoạch backup đồng bộ hai DB, cảnh báo khi job nền lỗi.
8. **UX — 7.0.** Phía khách đồng bộ (header/footer chung, sáng/tối, `/dat-san` làm kỹ cho điện thoại). Phía nhân viên và một phần giỏ hàng/đơn hàng vẫn dùng `alert()`.

---

## 4. Những gì đã làm tốt (giữ nguyên, dùng khi phỏng vấn)

1. **Bảo mật có chiều sâu** — đủ để kể thành một câu chuyện riêng trong phỏng vấn (vấn đề → đo → sửa → kiểm lại, tài liệu 32–38).
2. **Tách microservice có lý do và có ranh giới kiểm tra được** — gateway, token dịch vụ ngắn hạn, scope theo vai trò, outbox có backoff và trạng thái `dead`.
3. **Logic tiền bạc cẩn thận** — tính phí theo giao khoảng giờ cao điểm, cộng dồn khi chuyển sân, huỷ hoá đơn không đổi trạng thái booking, giới hạn giảm giá tay theo vai trò.
4. **Test bám dữ liệu thật** — `lib/day.fixture.json` là response thật, đổi shape là test đỏ; có test bắt `.isInt()` trần trên id, test ghim SHA cho Actions.
5. **Deploy thật, chạy được, tự phục hồi** — Render + Aiven TLS, hai tiến trình một container, reset đêm.
6. **Kỷ luật ghi chép** — mỗi thay đổi lớn có kế hoạch và kết quả kèm ảnh.

---

## 5. Những gì cần cải thiện

### 5.1 🔴 Nghiêm trọng — làm trước mọi việc khác

| ID | Vấn đề | Bằng chứng | Hậu quả | Đề xuất |
|---|---|---|---|---|
| R1 | `main` có 4 test chập chờn | mục 2.2 | CI mất giá trị; mọi người quen lờ đi màu đỏ | Tìm nguyên nhân (cổng/timer/rate-limiter dùng chung giữa các test), cô lập hoặc dùng fake timer; chạy cả bộ 5 lần liên tiếp đều xanh mới coi là xong |
| R2 | Không có linter | mục 2.3 | ~68k dòng không có chuẩn chung; người review CV thấy ngay | ESLint (+ plugin react-hooks) cho backend và frontend, sửa lỗi hiện có theo đợt, thêm bước lint vào CI |
| R3 | Một tài khoản chỉ đăng nhập một thiết bị | `AuthService.js:97` | Khách đặt trên điện thoại rồi mở laptop → bị đá; lỗi gặp ngay tuần đầu | Bảng `user_sessions` (mỗi thiết bị một refresh token), giữ cơ chế xoay vòng + grace; "đăng xuất mọi thiết bị" khi đổi mật khẩu |

### 5.2 🟠 Quan trọng — trong tháng tới

| ID | Vấn đề | Đề xuất |
|---|---|---|
| I1 | Thiếu chức năng lõi của quán sân: nhắc lịch (FR-BOOK-07), thanh toán online thật, hoàn tiền, OTP số điện thoại, màn hình `booking_policy`/`notification_policy` | Ưu tiên theo giá trị cho chủ sân: nhắc lịch → màn hình chính sách → VNPay/MoMo sandbox → hoàn tiền → OTP |
| I2 | Phạm vi phình sang Thi đấu | **Đóng băng** phần thi đấu (chỉ sửa lỗi) đến khi xong I1 |
| I3 | 69 nhánh đã merge chưa xoá; kế hoạch 46 dở dang | Xoá nhánh đã merge; quyết định kế hoạch 46: đo nốt và merge, hoặc ghi rõ lý do dừng |
| I4 | Tài liệu tiến độ sai và chồng nhau | Chỉ giữ **một** nguồn tiến độ (`00-tien-do.md`), sửa `ProjectProgress.md` thành link trỏ sang hoặc cập nhật Phase 6; ghi chú vì sao không có kế hoạch 44 |
| I5 | Dừng commit 1 tháng | Viết roadmap ngắn cho giai đoạn tiếp theo (mục 6) để dự án có hướng rõ ràng |

### 5.3 🟡 Nên làm

| ID | Vấn đề | Đề xuất |
|---|---|---|
| N1 | 15 trang dùng `alert()`, gồm 2 trang phía khách | Chuyển sang `InlineNotice` + `utils/serverMessage.js`, làm Cart và OrderDetail trước |
| N2 | Không có error tracking, log backend không có cấu trúc | Sentry (gói miễn phí) cho cả backend và frontend; `pino` cho backend giống service thi đấu |
| N3 | Job nền chạy trong tiến trình web | Ghi chú giới hạn "chỉ 1 instance" vào tài liệu triển khai; về sau dùng khoá DB (`GET_LOCK`) hoặc worker riêng |
| N4 | Chưa có kế hoạch backup đồng bộ hai DB | Viết quy trình backup/khôi phục cho bản cài thật trong `DeploymentGuide.md` |
| N5 | i18n đã merge nhưng SRS ghi "chỉ tiếng Việt" | Quyết định i18n có trong phạm vi không, rồi cập nhật SRS §4.3 cho khớp |
| N6 | Không đo coverage | Thêm `--coverage` vào CI, công bố con số trong README (chưa đặt ngưỡng chặn) |

---

## 6. Lộ trình đề xuất

| Giai đoạn | Thời lượng | Việc | Tiêu chí xong |
|---|---|---|---|
| **A. Dọn nền** | 2 tuần | R1, R2, I3, I4 | CI xanh 5 lần liên tiếp; lint chạy trong CI; ≤ 10 nhánh còn lại; một nguồn tiến độ duy nhất |
| **B. Lõi kinh doanh** | 4 tuần | R3, I1 (nhắc lịch + màn hình chính sách), N1 | Khách đăng nhập 2 thiết bị không bị đá; nhận email nhắc lịch; không còn `alert()` |
| **C. Tiền thật & vận hành** | 4 tuần | I1 (VNPay/MoMo sandbox, hoàn tiền), N2, N3, N4 | Thanh toán sandbox chạy hết vòng; lỗi production hiện trên Sentry; có quy trình backup đã thử khôi phục |
| **D. Mở lại Thi đấu** | sau C | Thu lệ phí online, v.v. | — |

Mỗi giai đoạn vẫn đi theo vòng làm việc hiện tại: nhánh → kế hoạch → duyệt → kiểm thử thật (laptop + điện thoại) → báo cáo → duyệt → merge.

---

## 7. Câu hỏi chờ chủ dự án quyết định

1. Mục tiêu chính của dự án lúc này là **portfolio xin việc** hay **đưa cho một quán sân dùng thật**? Câu trả lời đổi thứ tự ưu tiên: portfolio thì ưu tiên R1, R2 và câu chuyện kỹ thuật; dùng thật thì ưu tiên R3, I1 và N2.
2. Đồng ý **đóng băng phần Thi đấu** (I2) không?
3. Kế hoạch 46 (k6 lưới ngày): đo nốt rồi merge, hay dừng hẳn?
4. i18n (N5): giữ trong phạm vi hay bỏ?
5. Duyệt giai đoạn A để bắt đầu không?

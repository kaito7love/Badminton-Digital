# Kế hoạch 68 — Siết bảo mật sau lần đánh giá 24/11/2026

Nhánh: `fix/ke-hoach-68-siet-bao-mat`, cắt từ `backup/main-truoc-giai-doan-a` @ `84c5f14`. Chỉ merge vào backup, không đụng `main`, không push.
Trạng thái: **chờ bạn duyệt.** Chưa sửa dòng code nào.

## 1. Đánh giá hiện tại (đã đo thật hôm nay)

**Kết luận: khá tốt, khoảng 8/10 với một web app quản lý sân cỡ nhỏ-vừa. Không có lỗ hổng nghiêm trọng.** Nền móng đến từ đợt kiểm thử bảo mật 32–38 (tổng hợp ở `38-tong-hop-ket-qua-kiem-thu-bao-mat.md`). Sau đợt đó có thêm 73 commit, gồm VNPay, lệ phí thi đấu, hộp thư, danh sách thiết bị và trang Cài đặt; các phần này đều đã có file test bảo mật riêng.

| Mảng | Đánh giá | Bằng chứng hôm nay |
|---|---|---|
| Thư viện | Tốt | `npm audit --omit=dev`: backend 8, frontend 2, service 7, **toàn mức moderate, 0 cao/nghiêm trọng**. Lỗ "open redirect" của react-router không khai thác được: đích chuyển hướng sau đăng nhập chỉ lấy từ `location.state` (lịch sử trình duyệt), không lấy từ URL. |
| Bí mật trong repo | Tốt | Không file `.env` / `.keys` / `.pem` nào được git theo dõi; quét mẫu khoá AWS/GitHub/Stripe/Google/khoá riêng: 0. |
| Đăng nhập, phiên | Tốt | Mật khẩu 8–72 byte + danh sách cấm; phiên theo từng thiết bị, xoay vòng refresh token, thu hồi ngay khi đăng xuất/đổi mật khẩu; đăng nhập không lộ tài khoản có tồn tại hay không. Thử thật trên :5000: token rác → 401, token `alg: none` → 401. |
| Phân quyền | Tốt | 262 test bảo mật cần DB (IDOR, chéo chi nhánh, vai trò) đạt ở lần chạy gần nhất (kế hoạch 66). |
| Header, CORS | Tốt | Thử thật: CSP `script-src 'self'`, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, không có `X-Powered-By`; origin lạ không được phản chiếu CORS. |
| Tiền | Tốt | Webhook thanh toán và IPN VNPay kiểm chữ ký bằng so sánh thời gian hằng (`timingSafeEqual`), đóng khi chưa cấu hình; giá do client gửi bị bỏ qua. |
| Ghi file, SQL | Tốt | Chỉ một chỗ ghi file (sơ đồ mặt bằng), tên file dựng từ `branchId` số nguyên lấy từ DB; không có câu SQL nào ghép chuỗi bằng template literal. |
| `/api-docs` | Tốt | Tắt mặc định ở production (`ENABLE_API_DOCS`), Render không bật. |

**Chỗ còn nên siết** là nội dung của kế hoạch này:
- giới hạn thử mật khẩu chỉ tính theo IP;
- đổi mật khẩu không có giới hạn;
- `jwt.verify` chưa ghim thuật toán;
- `ci.yml` thiếu `permissions` (R16 còn mở từ đợt 38);
- lỗi JSON hỏng trả nguyên văn câu báo lỗi của trình phân tích;
- hàm chuyển hướng sau đăng nhập chưa tự chặn đường dẫn lạ.

Ba việc lớn hơn để bạn quyết riêng: token SSE trong URL, xác thực hai lớp cho admin, token nằm trong `localStorage`.

## 2. Việc đề xuất

### S1 🟠 Giới hạn đăng nhập sai theo từng tài khoản
- **Hiện tại:** `POST /auth/login` giới hạn **10 lần/15 phút/IP**. Kẻ dò mật khẩu đổi IP liên tục (botnet, proxy) thì dò một tài khoản mãi không bị chặn.
- **Vì sao trước đây không làm:** nếu khoá theo tài khoản, người lạ cố tình nhập sai có thể khoá tài khoản người thật (ghi chú trong `authRoutes.js`).
- **Đề xuất cân bằng:**
  - Thêm limiter thứ hai, khoá theo định danh đã chuẩn hoá (SĐT/email viết thường, bỏ khoảng trắng).
  - **Chỉ đếm lần sai** (`skipSuccessfulRequests`).
  - Ngưỡng cao hơn hẳn mức một người thật gõ nhầm: **20 lần sai/30 phút**.
  - Khi chạm ngưỡng: trả 429 với câu báo chung, chỉ chặn tài khoản đó, các tài khoản khác không ảnh hưởng.
  - Ghi audit `auth.account_throttled`. Định danh trong audit được che bằng `maskEmail`/`maskPhone`.
  - Tự mở khoá sau 30 phút; đặt lại mật khẩu qua email vẫn dùng được, nên người thật không bị kẹt.
- Bộ đếm nằm trong bộ nhớ, giống các limiter khác. Hệ thống vốn chạy **một instance** (DeploymentGuide §9).

### S2 🟡 Giới hạn đổi mật khẩu
- **Hiện tại:** `PUT /auth/change-password` không có limiter. Ai chiếm được một phiên đang mở có thể dò mật khẩu hiện tại không giới hạn, rồi dùng nó ở nơi khác.
- **Đề xuất:** **10 lần/15 phút theo người dùng** (khoá theo `req.user.id`, không theo IP).

### S3 🟡 Ghim thuật toán JWT
- **Hiện tại:** `jsonwebtoken` 9.0.3 đã từ chối `alg: none` (đã thử thật), nhưng ba lời gọi `jwt.verify` trong `utils/jwt.js` (access, refresh, đặt lại mật khẩu) chưa chỉ định thuật toán.
- **Đề xuất:** thêm `{ algorithms: ['HS256'] }` cho cả ba, kèm test: token ký HS512 bằng đúng secret vẫn phải bị từ chối.

### S4 🟡 `permissions` cho `ci.yml` (R16)
- **Đề xuất:** thêm `permissions: contents: read` ở đầu `.github/workflows/ci.yml`. `GITHUB_TOKEN` khi đó chỉ đọc được repo, dù cài đặt mặc định của repo là gì.
- Thêm vào test kiểm workflow có sẵn: mọi file workflow phải khai `permissions`.

### S5 🟡 Không trả nguyên văn lỗi phân tích JSON
- **Hiện tại:** gửi `{bad` → 400 kèm câu báo lỗi của trình phân tích JSON (`Expected property name or '}' in JSON at position 1…`). Không lộ bí mật nhưng là chi tiết nội bộ thừa.
- **Đề xuất:** `errorHandler` nhận `err.type === 'entity.parse.failed'` → 400, câu chung "Dữ liệu gửi lên không đúng định dạng JSON." Làm tương tự cho body quá lớn (`entity.too.large`) → 413.

### S6 🟡 Chuyển hướng sau đăng nhập chỉ nhận đường dẫn nội bộ
- **Hiện tại:** không khai thác được, vì `from` chỉ đến từ `location.state`. Nhưng `redirectAfterLogin` (`utils/roles.js`) chưa tự kiểm.
- **Đề xuất:** chỉ nhận chuỗi bắt đầu bằng `/`; từ chối `//…`, `/\…`, mọi chuỗi chứa `\` hoặc `://`. Sai thì về trang chủ của vai trò.
- Áp cả cho `RegisterPage`. Thêm test Vitest cho các dạng `//evil.com`, `/\evil.com`, `https://evil.com`.
- Mục đích: nếu sau này có ai đưa `?from=` lên URL thì vẫn an toàn.

## 3. Ba việc lớn: bạn quyết làm hay tiếp tục chấp nhận

| # | Việc | Rủi ro hiện tại | Công sức | Đề xuất mặc định |
|---|---|---|---|---|
| L1 | **Token SSE trong URL** (`?token=` cho `/realtime/stream` và SSE thi đấu) → thay bằng vé dùng một lần, sống 30 giây | Token có thể nằm trong log proxy hoặc lịch sử. Hiện đã giảm nhẹ: nginx tắt log luồng SSE, token chỉ sống 15 phút. | Vừa: backend + `realtimeClient` + cổng thi đấu | **Để kế hoạch riêng sau** |
| L2 | **Xác thực hai lớp (TOTP) cho admin/quản lý** | Lộ mật khẩu admin là lộ toàn bộ chuỗi chi nhánh | Lớn: bảng mới, màn hình bật/tắt, mã khôi phục | **Để kế hoạch riêng sau** |
| L3 | **Token trong `localStorage`** → cookie `HttpOnly` | Chỉ đáng lo nếu lọt XSS. Đã giảm nhẹ: CSP chặn script lạ, không có chỗ nào chèn HTML thô. | Rất lớn: đổi kiến trúc đăng nhập, CSRF | **Giữ chấp nhận** |

Các lỗi moderate còn lại của thư viện vẫn **giữ chấp nhận** như đợt 38:
- `uuid` qua `sequelize`/`exceljs`: code không gọi hàm có lỗi;
- `minimatch`/`glob` qua `sequelize-cli`: chỉ chạy khi migrate, không nhận đầu vào từ người dùng;
- `react-router` 6: bản sửa là major 7, và không khai thác được như đã nói ở trên.

## 4. Test

- **Đơn vị (Jest/Vitest):**
  - S1: chuẩn hoá định danh.
  - S3: HS512 bị từ chối, HS256 đúng secret vẫn qua.
  - S5: `errorHandler` với `entity.parse.failed` và `entity.too.large`.
  - S6: các dạng đường dẫn lạ.
  - S4: test workflow phải có `permissions`.
- **Test bảo mật cần DB (`tests-security`), viết mới:**
  - S1: 20 lần sai vào tài khoản A từ 20 IP khác nhau → lần 21 bị 429, kể cả khi mật khẩu đúng. Cùng lúc tài khoản B đăng nhập bình thường. Đăng nhập đúng không làm tăng bộ đếm.
  - S2: lần đổi mật khẩu thứ 11 → 429. Người dùng khác không bị ảnh hưởng.
- **Kiểm thật trên môi trường tạm riêng** (DB tạm, không đụng :5000 của bạn):
  - Lặp lại các kịch bản trên bằng HTTP thật.
  - Đăng nhập trên giao diện với tài khoản đang bị chặn: báo lỗi đúng, không treo.
  - Luồng `/dat-san` → đăng nhập → quay lại vẫn chạy.
  - Laptop và điện thoại.
- **Toàn bộ bộ tự động:** backend, bảo mật, Vitest, competition-service, ESLint, build, `docs:build`, kiểm ranh giới.

## 5. Câu hỏi cần bạn chốt (đề xuất mặc định in đậm)

- **Q1. Phạm vi:** **làm S1–S6** / chỉ làm một số mục (nói rõ mục nào).
- **Q2. Ngưỡng S1:** **20 lần sai / 30 phút / tài khoản** / ngưỡng khác.
- **Q3. Khi tài khoản bị chặn ở S1, câu báo nói gì:** **câu chung "Quá nhiều lần thử, vui lòng thử lại sau hoặc dùng Quên mật khẩu."** / nói rõ "tài khoản tạm khoá 30 phút".
- **Q4. L1–L3:** **không làm trong kế hoạch này** (L1, L2 để kế hoạch riêng; L3 giữ chấp nhận) / đưa L1 hoặc L2 vào luôn.
- **Q5. CLAUDE.md:** **thêm 1 dòng** về limiter theo tài khoản và việc ghim HS256 / không sửa.
- **Q6. Báo cáo:** **`68-ket-qua-…md` kèm số đo trước/sau** / chỉ tóm tắt.

## 6. Tiêu chuẩn xong

- Dò mật khẩu một tài khoản từ nhiều IP bị chặn sau 20 lần sai, người dùng khác không bị ảnh hưởng.
- Đổi mật khẩu có giới hạn; JWT chỉ nhận HS256; `ci.yml` có `permissions`.
- Lỗi JSON hỏng trả câu chung; chuyển hướng sau đăng nhập không nhận đường dẫn ra ngoài.
- Mọi bộ test xanh; báo cáo 68 kèm số đo.
- **Chờ bạn duyệt rồi mới merge** vào backup (`--no-ff`).

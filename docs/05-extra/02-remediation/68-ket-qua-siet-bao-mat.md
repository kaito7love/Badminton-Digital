# Kết quả 68 — Siết bảo mật sau lần đánh giá 24/11/2026

Nhánh `fix/ke-hoach-68-siet-bao-mat`, cắt từ `backup/main-truoc-giai-doan-a` @ `84c5f14`. Kế hoạch: `68-ke-hoach-siet-bao-mat.md`.
Bạn duyệt theo đề xuất mặc định Q1–Q6 ("Duyệt mặc định", 24/11/2026):
- làm S1–S6;
- ngưỡng 20 lần sai / 30 phút;
- câu báo chung;
- không làm L1–L3;
- thêm 1 dòng CLAUDE.md;
- báo cáo kèm số đo.

**Chưa merge, chưa push.**

## 1. Đã làm

| # | Việc | Ở đâu |
|---|---|---|
| S1 | Limiter thứ hai cho `POST /auth/login`, khoá theo **tài khoản**. Định danh chuẩn hoá đúng như `AuthService.login`: `0903 333 333` = `+84903333333` = `0903333333`; email viết thường. Chỉ đếm lần sai (`skipSuccessfulRequests`), ngưỡng 20 lần / 30 phút. Chạm ngưỡng → 429 với câu chung "Quá nhiều lần thử, vui lòng thử lại sau hoặc dùng Quên mật khẩu." Ghi audit `auth.account_throttled`, định danh đã che, **một dòng mỗi lần bị chặn** dù kẻ dò còn gửi tiếp. Limiter theo IP cũ giữ nguyên. "Quên mật khẩu" không đi qua limiter này. | `backend/src/utils/loginThrottle.js` (mới), `routes/authRoutes.js`, `utils/authAudit.js` |
| S2 | `PUT /auth/change-password`: 10 lần / 15 phút, khoá theo `req.user.id` (không theo IP). | `routes/authRoutes.js` |
| S3 | Cả ba `jwt.verify` (access, refresh, đặt lại mật khẩu) ghim `algorithms: ['HS256']`. | `utils/jwt.js` |
| S4 | `permissions: contents: read` cho `ci.yml` (đóng R16). Test mới: mọi file workflow phải khai `permissions:`. | `.github/workflows/ci.yml`, `tests/groupDRules.test.js` |
| S5 | `errorHandler`: `entity.parse.failed` → 400 "Dữ liệu gửi lên không đúng định dạng JSON."; `entity.too.large` → 413 "Dữ liệu gửi lên quá lớn." | `middleware/errorHandler.js` |
| S6 | Hàm mới `safeInternalPath`: chỉ nhận chuỗi bắt đầu bằng `/`; từ chối `//…`, mọi `\`, `://` và ký tự điều khiển. Dùng trong `redirectAfterLogin` và `RegisterPage`. | `frontend/src/utils/roles.js`, `pages/Login/RegisterPage.jsx` |
| Q5 | Thêm một câu vào đoạn đăng nhập của CLAUDE.md: limiter theo tài khoản, limiter đổi mật khẩu, ghim HS256. | `CLAUDE.md` |

Ngoài phạm vi, không làm (Q4):
- L1 (vé SSE dùng một lần) và L2 (TOTP cho admin) để kế hoạch riêng.
- L3 (token trong `localStorage`) giữ chấp nhận.

## 2. Đo trước / sau bằng HTTP thật

- **"Trước":** môi trường tạm :5097, chạy code backup trước kế hoạch 68.
- **"Sau":** môi trường tạm mới :5099 + service :5199, DB `bd_full_fix68_walk` / `comp_full_fix68_walk`, `NODE_ENV=production`.
- :5099 chạy với `TRUST_PROXY_HOPS=1`, như docker-compose sau nginx. Nhờ vậy mỗi yêu cầu mang một IP riêng qua `X-Forwarded-For`, giả kẻ dò dùng nhiều IP. :5097 tin 0 proxy, nên ở đó không giả được nhiều IP.
- Script: `probe68-http.js`.
- Không đụng :5000 của bạn.

| Kiểm | Trước (:5097) | Sau (:5099) |
|---|---|---|
| S1: 20 lần sai vào một tài khoản từ 20 IP, lần 21 mật khẩu **đúng** | Không giả được nhiều IP ở :5097. Ở tầng route (test đơn vị chạy trên code cũ), lần 21 vẫn **200**: dò mãi không bị chặn. | 20 × 401, lần 21 → **429** kèm câu chung; mất khoảng 5–8 s cho cả 21 lần |
| S1: tài khoản khác đăng nhập ngay sau đó | 200 | **200**, không bị ảnh hưởng |
| S1: nhật ký | — | `auth.account_throttled`, `outcome=failure`, `identifier = "098***255"`, có IP của kẻ dò; **không** chứa số điện thoại đầy đủ hay mật khẩu |
| S2: 10 lần đổi mật khẩu sai, lần 11 mật khẩu cũ **đúng** | 10 × 400, lần 11 → **200 "Đổi mật khẩu thành công."** | 10 × 400, lần 11 → **429** |
| S3: access token ký **HS512** bằng đúng secret của server, gọi `/auth/me` | **200** (thư viện mặc định nhận cả HS256/384/512) | **401** |
| S3: token HS256 bình thường | 200 | 200 |
| S5: body `{bad` | 400 `Expected property name or '}' in JSON at position 1 (line 1 column 2)` | 400 `Dữ liệu gửi lên không đúng định dạng JSON.` |
| S5: body 200 KB | 413 `request entity too large` | 413 `Dữ liệu gửi lên quá lớn.` |

S3 "trước" không phải lỗ khai thác được: muốn ký HS512 vẫn phải biết secret. Ghim thuật toán để thư viện không bao giờ tin thuật toán do token tự khai.

## 3. Đi thật trên giao diện (Chrome, laptop 1440×900 và điện thoại 390×844)

Script: `probe68-ui.js`.

| Luồng | Laptop | Điện thoại |
|---|---|---|
| U1. Tài khoản đang bị chặn (S1), nhập đúng mật khẩu, bấm "Đăng nhập" | Hiện câu báo sau 455 ms, vẫn ở `/login`, nút còn bấm được, có link "Quên mật khẩu?" | như laptop (478 ms) |
| U2. `/dat-san` → chọn ô → "Đăng nhập để đặt" → đăng nhập → quay lại | Về `/dat-san`, hộp xác nhận mở lại đúng ô (không bấm đặt) | như laptop |
| U3. S6: đích chuyển hướng `//example.invalid/x` nằm trong `history.state`, rồi đăng nhập khách | **Sau:** `/my-bookings` cùng origin. **Trước:** cũng ở lại cùng origin nhưng rơi vào `/`. Đúng như kế hoạch đã nói: trước đây chưa khai thác được, giờ thì chặn rõ ràng. | **Sau:** `/my-bookings` |

U1, laptop và điện thoại:

![tài khoản bị chặn, laptop](68-anh/sau-tai-khoan-bi-chan-laptop.png)
![tài khoản bị chặn, điện thoại](68-anh/sau-tai-khoan-bi-chan-dien-thoai.png)

U2, quay lại `/dat-san` sau khi đăng nhập:

![đặt sân, laptop](68-anh/sau-dat-san-quay-lai-laptop.png)
![đặt sân, điện thoại](68-anh/sau-dat-san-quay-lai-dien-thoai.png)

## 4. Bộ tự động

| Bộ | Kết quả |
|---|---|
| Backend Jest | **1075/1075** (thêm `tests/securityHardening68.test.js` 14 test + 2 test workflow) |
| Test mới chạy trên **code cũ** (để chắc test bắt được lỗi) | 8 hỏng: S1 ×2, S2, S3 ×2, S5 ×2, `ci.yml` thiếu `permissions` |
| Bảo mật cần DB (`test:security`, DB `bd_full_fix68_test`) | **265/265** (thêm `login-throttle.security.test.js` 3 test) |
| Vitest | **696/696** (thêm 11 test cho S6) |
| competition-service | **447/447** (18 phút; không đổi code service, chạy để chắc) |
| ESLint frontend | 0 lỗi (21 cảnh báo cũ, không đổi) |
| `vite build` | đạt |
| `docs:build` | 136 operation, khớp 1-1 với route (không thêm route mới) |

**Một test cũ phải sửa, và đây là đúng ý S2.**
- `auth-session.security.test.js`, khối "R2/A3: chính sách mật khẩu", đổi mật khẩu cùng một người dùng hơn 10 lần trong một file. Sau S2, lần thứ 11 nhận 429 thay vì 400.
- Đã cho khối đó một tài khoản riêng, tạo thẳng qua `AuthService` để không chạm limiter đăng ký/đăng nhập theo IP. Nội dung các kiểm chính sách mật khẩu giữ nguyên.

## 5. Ảnh hưởng tới người dùng thật

- **Người gõ nhầm mật khẩu:** phải sai 20 lần trong 30 phút mới bị chặn. Đăng nhập đúng không tính. Bị chặn thì tự mở sau 30 phút, hoặc dùng "Quên mật khẩu".
- **Kẻ phá cố tình nhập sai để khoá tài khoản người khác:** khoá được tài khoản đó tối đa 30 phút mỗi lần. Tài khoản khác không ảnh hưởng. Mỗi lần bị chặn để lại một dòng audit `auth.account_throttled` để admin thấy.
- **Bản demo trên Render:** tài khoản demo dùng chung, nên một khách ghé xem gõ sai 20 lần sẽ chặn tài khoản demo đó 30 phút. Rủi ro nhỏ, và chính là điều S1 muốn chặn với tài khoản thật.
- Bộ đếm nằm trong bộ nhớ như mọi limiter khác. Hệ thống chạy một instance (DeploymentGuide §9), khởi động lại server thì bộ đếm về 0.

## 6. Môi trường tạm còn chạy (dọn khi bạn bảo)

- **Server:** backend :5099 + service :5199, PID trong `scratchpad/f68walk-pids.json`.
- **DB tạm:** `bd_full_fix68_walk`, `comp_full_fix68_walk`, `bd_full_fix68_test`, `comp_full_fix68_svc_test`.
- **Worktree:** `scratchpad/fix68-wt`.

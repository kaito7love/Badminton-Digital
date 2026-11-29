# Kết quả 70 · P1 — Tài khoản demo không bị khoá đăng nhập

Nhánh: `fix/ke-hoach-70-p1-demo-khong-khoa`, cắt từ `docs/ke-hoach-70-huong-portfolio` (kế hoạch 70, cắt từ backup @ `90e382c`). Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Vấn đề
Kế hoạch 68 (S1) thêm limiter theo tài khoản: 20 lần đăng nhập sai trong 30 phút thì tài khoản bị chặn. Trên bản demo, mật khẩu của 6 tài khoản demo được in sẵn trên trang đăng nhập. Vì vậy chỉ cần một người gõ sai 20 lần (cố ý hoặc vô tình) là người xem tiếp theo bị chặn 30 phút với thông báo "Quá nhiều lần thử". Báo cáo 69 đã ghi nhận lỗi này.

## 2. Đã sửa
| File | Thay đổi |
|---|---|
| `backend/src/utils/demoMode.js` | Thêm `LOCKED_DEMO_PHONES` (SĐT của đúng 6 tài khoản demo, không gồm admin) và `isLockedDemoLoginKey(key)`. Hàm này chỉ trả `true` khi `DEMO_MODE=true` và khoá limiter (`email:…` / `phone:…`) thuộc một tài khoản demo |
| `backend/src/routes/authRoutes.js` | `accountLoginLimiter.skip` bỏ qua các khoá đó |

Phần **không đổi**:
- Limiter theo IP (10 lần / 15 phút) vẫn áp cho mọi tài khoản, kể cả tài khoản demo.
- Admin vẫn bị limiter theo tài khoản đếm như thường, vì mật khẩu admin bản demo là bí mật (`DEMO_ADMIN_PASSWORD`).
- Khi `DEMO_MODE` tắt (mọi bản cài thật), hành vi giống hệt kế hoạch 68.

## 3. Kiểm thử
**Test mới**
- `tests/demoMode.test.js` thêm 4 test: chỉ bỏ qua khi `DEMO_MODE=true`; nhận email ở mọi kiểu hoa thường và SĐT ở mọi cách viết (`+84…`, có dấu cách); admin, tài khoản thường và khoá rỗng vẫn bị đếm; danh sách SĐT khớp seeder và không chứa SĐT admin.
- `tests-security/login-throttle.security.test.js` thêm 3 test chạy trên app thật + DB thử:
  1. Bật demo: 25 lần sai bằng email rồi 25 lần sai bằng SĐT của `manager.q3` → vẫn 401, mật khẩu đúng vẫn 200.
  2. Bật demo: admin sai 20 lần → lần sau 429.
  3. Tắt demo: `employee.q7` sai 20 lần → 429.
- **Đã thử gỡ bản sửa:** test 1 chuyển đỏ, hai test kia vẫn xanh, đúng như mong đợi. Bản nháp đầu của test 1 dùng xen kẽ email và SĐT nên xanh cả khi chưa sửa, vì đó là hai bộ đếm riêng. Tôi đã viết lại test cho đúng.

**Cả bộ** (DB thử mới `bd_p1_test`, migrate + seed từ đầu)
| Bộ | Kết quả |
|---|---|
| `npm run lint` (backend) | 0 lỗi |
| `npm test` | 73 bộ, **1079/1079** (trước đây 1075) |
| `npm run test:security` | 14 bộ, **268/268** (trước đây 265) |

**HTTP thật** — server tạm :5098, `DEMO_MODE=true`, `TRUST_PROXY_HOPS=1`, mỗi lần gọi mang một IP riêng:
| Tài khoản | Sai | Mã trả về | Mật khẩu đúng sau đó |
|---|---|---|---|
| Khách demo `0903333333` | 25 lần | 401 × 25 | **200** |
| Quản lý demo `manager.q7@badminton.com` | 25 lần | 401 × 25 | **200** |
| Admin | 20 lần | 401 × 20 | **429** (vẫn được bảo vệ) |

Gửi 11 lần sai vào `0903333333` từ **cùng một IP**: 10 lần đầu trả 401, lần thứ 11 trả **429**, tức limiter theo IP vẫn chặn.

## 4. Ảnh hưởng
- **Người xem bản demo:** không còn bị chặn vì người khác gõ sai.
- **Bản cài thật:** không có gì thay đổi.
- Không có migration và không có thay đổi giao diện.

## 5. Chưa làm (chờ bạn)
- Chưa cập nhật `CLAUDE.md` và `00-tien-do.md` (cần bạn đồng ý).
- Bước tiếp theo trong kế hoạch là P0 (merge backup vào `main` và push), đang chờ câu trả lời Q1.

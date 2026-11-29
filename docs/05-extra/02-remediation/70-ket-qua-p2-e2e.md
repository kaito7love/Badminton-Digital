# Kết quả 70 · P2 — E2E Playwright cho 6 luồng chính

Nhánh: `fix/ke-hoach-70-p2-e2e`, cắt từ backup @ `334637d`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

Ba câu trả lời cho Q4 (26/11):
- Giữ đúng 6 luồng.
- E2E **chỉ cảnh báo** trong giai đoạn đầu.
- Trên máy này dùng **Chrome đã cài sẵn**, không tải trình duyệt; trên CI thì runner tải Chromium của Playwright.

## 1. Đã làm
| File | Nội dung |
|---|---|
| `e2e/` (mới) | Gói riêng: `@playwright/test` **1.49.1** (gói dev, ghim đúng phiên bản), `playwright.config.js`, `tests/fixtures.js`, 6 file test, `README.md` |
| `.github/workflows/ci.yml` | Job mới **`e2e`**, `continue-on-error: true`, gồm các bước: MySQL 8.4 → migrate + seed → build frontend → server giống Render (`NODE_ENV=production`, backend phục vụ `frontend/dist`) → `npx playwright test`. Khi lỗi thì tải report, trace và log server lên artifact `e2e-report` (`actions/upload-artifact` ghim SHA của v4.6.2, lấy bằng `git ls-remote`). Workflow nay có 6 job |
| `.gitignore` | Bỏ qua `e2e/test-results/`, `e2e/playwright-report/`, `e2e/server.log` |
| `README.md` | Thêm một dòng E2E vào bảng Kiểm thử; sửa "CI gồm năm job" thành sáu job |
| `70-anh/p2-e1-menu-admin-dien-thoai.png` | Ảnh bằng chứng cho phát hiện E1 |

Không sửa code ứng dụng.

**Cách bộ test chạy:**
- Mỗi luồng chạy ở hai cỡ màn hình: `laptop` 1440×900 và `dien-thoai` 390×844 (bật cảm ứng và chế độ mobile).
- Mỗi "thiết bị" (browser context) mang một IP riêng qua `X-Forwarded-For`, chỉ gắn cho request `/api/`. Server chạy `TRUST_PROXY_HOPS=1` giống Render, nên các limiter đăng nhập/đăng ký theo IP không chặn bộ test. Ban đầu tôi gắn header cho mọi request, Google Fonts từ chối vì CORS, nên chuyển sang chỉ gắn cho `/api/`.
- Luồng nào cần khách thì đăng ký một khách mới qua API, để không đụng giới hạn 5 lịch mỗi khách.
- Đăng nhập luôn qua đúng form `/login`.
- Chọn phần tử theo vai trò và nhãn truy cập (`aria-label` của ô lưới đặt sân, tên nút, tiêu đề), không dùng class CSS.

## 2. Sáu luồng và điểm kiểm
| # | Luồng | Kiểm những gì |
|---|---|---|
| 1 | Khách vãng lai chọn giờ ở `/dat-san` → đăng nhập giữa chừng → đặt | Lưới ngày mai thay cho hôm nay; hộp xác nhận đúng ngày và giờ; bị chuyển sang `/login`, rồi quay lại đúng lựa chọn ("được giữ nguyên"), hộp hiện đúng SĐT; đặt xong sang `/my-bookings` thấy giờ đó ở trạng thái "Chờ xác nhận" |
| 2 | Nhân viên mở sân → 2 chai nước → đóng sân, thu tiền mặt | Thẻ sân "Đang chơi" và tên khách; dòng "x2 20.000đ"; hộp thanh toán "Phụ kiện: 20.000đ"; hoá đơn `BD-x-xxxxxxxx`, "ĐÃ THU"; sân trở về trống; Lịch sử có phiên đó, 20.000₫, "Đã thanh toán" |
| 3 | Khách đặt hàng online (tiền mặt) → quầy chốt | Giỏ, trang xác nhận (tiền mặt được chọn sẵn, SĐT điền sẵn) → "Đặt hàng thành công", "Chờ nhận hàng"; **thiết bị nhân viên** thấy thông báo "Đơn #N vừa được đặt" và dòng "#N … Đang mở" trong Lịch sử › Bán lẻ; chốt đơn → dòng "Đã thanh toán 35.000₫"; khách tải lại thấy "Hoàn thành" và số hoá đơn |
| 4 | Admin xem báo cáo, đổi chi nhánh | Báo cáo hiện "/4 sân đang khai thác"; chọn Quận 3 → request `/reports/dashboard` mang `X-Branch-Id` của Quận 3 → trang hiện "/3 sân"; F5 vẫn ở Quận 3; đổi lại chi nhánh chính |
| 5 | Quản lý Quận 3 không vào được chi nhánh khác | Thấy đúng 3 sân; không có ô chọn chi nhánh; `/settings` bị đẩy ra; gọi API bằng chính phiên đó: `X-Branch-Id` của chi nhánh chính → **403**, sân của chi nhánh chính → **404**, sân của mình → 200 (3 sân) |
| 6 | Đổi mật khẩu → thiết bị khác bị đăng xuất | A thấy B trong "Thiết bị đăng nhập"; đổi mật khẩu → "Đã đổi mật khẩu."; tải lại thì A chỉ còn chính nó; **B tải lại bị đưa về `/login`**; thiết bị C đăng nhập bằng mật khẩu cũ bị từ chối, bằng mật khẩu mới thì vào được |

Hai chỗ cố ý, ghi ngay đầu file test:
- **Luồng 3, bước chốt đơn** gọi `POST /sales-orders/:id/checkout` bằng phiên của nhân viên, vì giao diện nhân viên **chưa có nút chốt đơn online** (xem E3). Mọi bước khác đi qua giao diện.
- **Luồng 4 trên điện thoại** được đánh dấu `test.fail` vì lỗi E1. Hôm nay nó "đỏ như dự kiến". Khi E1 được sửa, Playwright sẽ báo test này đáng lẽ phải đỏ mà lại xanh, và lúc đó xoá dấu.

## 3. Kết quả chạy
Môi trường giống CI: worktree sạch không có `backend/.env`, DB **mới** `bd_e2e_test` (migrate + seed), build frontend mới, server `NODE_ENV=production` ở :5180 phục vụ luôn `frontend/dist`, Chrome 1 worker.

| Lượt | Kết quả | Thời gian |
|---|---|---|
| 1 (DB mới) | 12/12 đạt: 11 xanh + luồng 4 trên điện thoại "đỏ như dự kiến" | 1,5 phút |
| 2 (cùng DB, dữ liệu dồn từ lượt 1) | 12/12 đạt, giống lượt 1 | 1,5 phút |
| 3 (cùng DB) | 12/12 đạt, giống lượt 1 | 1,4 phút |

- Log server cả 3 lượt: **0 dòng lỗi**.
- Đã chạy một bản sao tạm của luồng 4 **không có** `test.fail` trên điện thoại: test đỏ đúng chỗ không tìm thấy ô chọn chi nhánh, tức đúng lý do E1 chứ không phải lý do khác. Bản sao đã xoá.
- Test ghim SHA cho Actions và test `permissions:` (`groupDRules.test.js`) vẫn 15/15. `ci.yml` đọc lại hợp lệ, 6 job.

**Chưa kiểm được trên máy này:** job `e2e` thật trên GitHub (chỉ chạy khi push, P0), Chromium của Playwright trên Linux (máy này dùng Chrome), Safari/Firefox.

## 4. Phát hiện (chưa sửa — chờ bạn quyết)
| ID | Mức | Phát hiện | Bằng chứng |
|---|---|---|---|
| **E1** | 🟠 | **Admin dùng điện thoại không đổi được chi nhánh.** Ô chọn chi nhánh trong `layouts/SidebarLayout.jsx` nằm trong khối `hidden md:flex` (chỉ hiện từ 768 px). Chú thích ngay trên nó ghi "mobile đã có 2 mục này trong bottom sheet riêng", nhưng ngăn "Thêm" chỉ có khối tài khoản, không có ô chọn chi nhánh | Luồng 4 trên điện thoại; cây truy cập của ngăn "Thêm" không có `combobox`; ảnh `70-anh/p2-e1-menu-admin-dien-thoai.png` |
| **E2** | 🟢 | Sau khi đổi mật khẩu, thẻ "Thiết bị đăng nhập" vẫn hiện các thiết bị **đã bị đăng xuất** cho tới khi tải lại trang. Server đã thu hồi đúng, chỉ giao diện không làm mới | Luồng 6: ngay sau "Đã đổi mật khẩu." vẫn còn 2 nút "Đăng xuất Chrome · Windows"; tải lại thì còn 0 |
| **E3** | 🟡 | Giao diện nhân viên **không có chỗ chốt đơn online** khách đã đặt (tiền mặt tại quầy). Đơn hiện trong Lịch sử › Bán lẻ ở trạng thái "Đang mở" nhưng không có nút; tài liệu WF-Employee §11 ghi là chốt bằng API | Luồng 3 |
| E4 | 🟢 | Trang `/login`: hai nhãn "Số điện thoại hoặc Email" và "Mật khẩu" không gắn với ô nhập (thiếu `htmlFor`/`id`), nên trình đọc màn hình không đọc được tên ô. Tên ô mật khẩu trong cây truy cập để trống | Khi viết luồng 1, `getByLabel` không tìm thấy ô nào |

## 5. Ảnh hưởng
- CI có thêm job `e2e` khoảng 5–7 phút, chạy song song với các job khác và không làm cả lần chạy đỏ.
- Không có migration, không thay đổi gì ở bản live.

## 6. Còn chờ bạn
- Có sửa E1–E4 không, và sửa lúc nào (mỗi lỗi một nhánh, có kế hoạch riêng).
- Chưa cập nhật `CLAUDE.md` và `00-tien-do.md`.
- Còn để nguyên: worktree `scratchpad/p3-wt` (đang ở nhánh P2), DB `bd_e2e_test`, server E2E :5180 (nếu còn chạy), server tạm :5098 của P1, các DB thử của P1/P3.

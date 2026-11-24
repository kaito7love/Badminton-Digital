# Kế hoạch 66 — Bỏ màn hình trắng khi chuyển trang

Nhánh: `fix/ke-hoach-66-man-hinh-trang` (cắt từ `backup/main-truoc-giai-doan-a` @ `75b8d71`, độc lập với nhánh 65). Chỉ merge vào backup, không đụng `main`, không push.
Trạng thái: **đã duyệt theo đề xuất mặc định Q1–Q6 và đã làm**, kết quả ở `66-ket-qua-man-hinh-trang-khi-chuyen-trang.md`.

## 1. Hiện tượng và nguyên nhân (đã đo thật)

**Bạn thấy:** bấm sang trang khác thì có một lúc cả màn hình trắng, rồi trang mới hiện ra.

**Nguyên nhân, đọc mã rồi đo lại trên Chrome:**
1. Mọi trang phía khách đều **tải lười** (`React.lazy` trong `routes/AppRoutes.jsx` và `features/competition/routes.jsx`): Đặt sân, Cửa hàng, Thi đấu, Giỏ hàng, Lịch của tôi, Tài khoản… Lần đầu mở một trang, trình duyệt phải tải file JS của trang đó.
2. Trong lúc chờ tải, `<Suspense fallback={<RouteFallback />}>` ở **gốc** `AppRoutes` thay **toàn bộ** màn hình bằng dòng "⏳ Đang tải trang…". Lý do: phía khách không có layout dùng chung đứng ngoài Suspense. Mỗi trang tự bọc `CustomerLayout` / `PublicShell` bên trong nó, nên header và nền tối biến mất theo trang cũ.
3. Bên dưới là `<body class="bg-gray-50">` trong `index.html`. Màu này là **gần trắng `rgb(249,250,251)` cả ở chế độ tối**, vì nền tối của app do từng layout tự vẽ, còn body thì không có màu tối.

**Số đo** (`probe-flash.js`): ghi từng khung hình lúc bấm menu, bản build production trên :5096, chế độ tối.

| Tình huống | Mạng máy này | Mạng chậm giả lập (150 ms, 200 KB/s) |
|---|---|---|
| Khách: Trang chủ → Đặt sân | trắng 5 khung (~80 ms) | **trắng ~1 s** |
| Khách: → Cửa hàng / Thi đấu / Giỏ hàng | trắng 25–70 ms | trắng 0,3–1,1 s |
| Nhân viên: chuyển giữa các trang quản trị | **không trắng** (sidebar + nền tối giữ nguyên) | không trắng |

- Phía quản trị không bị: `SidebarLayout` có `Suspense` riêng bọc `<Outlet/>`, sidebar và nền nằm ngoài nó. Ngoài ra `adminPrefetch.js` tải trước các trang hay dùng.
- Trên server dev Vite (:5173), từng module được biên dịch theo yêu cầu, nên khoảng trắng còn **dài hơn** bản build. Đó là lý do lúc chạy dev bạn dễ thấy hơn.
- Suy ra từ mã, chưa đo: khi bấm F5 hoặc mở thẳng đường dẫn, trước khi JS chạy xong body cũng trắng, vì lớp `dark` chỉ được gắn khi React đã khởi động (`ThemeContext`).

Ảnh lúc đang chờ (mạng chậm giả lập): cả màn hình chỉ còn chữ "⏳ Đang tải trang…" trên nền trắng, mất header (sẽ đưa vào báo cáo kết quả).

## 2. Cách sửa đề xuất — bốn lớp, mỗi lớp lo một phần

### A. Giữ nguyên trang cũ cho tới khi trang mới sẵn sàng (cốt lõi)
- Bật cờ `future={{ v7_startTransition: true }}` cho `BrowserRouter` (react-router 6.30.6, React 18.3.1). Mọi lần chuyển trang khi đó chạy trong `startTransition`. Với React 18, một lần chuyển kiểu transition mà bị treo vì đang tải chunk sẽ **giữ lại giao diện cũ** thay vì hiện fallback. Không còn khung trắng, header không biến mất. Đây cũng là hành vi mặc định của react-router 7, nên sau này nâng bản không phải đổi lại.
- **Thanh tiến trình mảnh** để người dùng biết cú bấm đã nhận (trang cũ đứng yên trong lúc chờ):
  - Bọc mọi `lazy()` bằng `lazyPage()` (file mới `routes/lazyPage.js`), có một bộ đếm "đang tải trang" thuần JS.
  - `RouteProgressBar` hiện một vạch 2–3 px màu emerald trên cùng **chỉ khi chờ quá ~120 ms**. Mạng nhanh thì không nhấp nháy gì.
- Phải kiểm kỹ: chỗ nào phụ thuộc vào việc chuyển trang xảy ra **ngay lập tức**, ví dụ khôi phục lựa chọn ở `/dat-san` sau khi đăng nhập, `?filter` trên URL, cuộn về đầu trang trong `SiteHeader`.

### B. Nền đúng màu ngay từ lúc trang chưa có JS
- File mới `frontend/public/theme-init.js`: đọc `localStorage.theme` (mặc định `dark`) rồi gắn lớp `dark` lên `<html>` **trước khi vẽ lần đầu**. Nạp đồng bộ trong `<head>` của `index.html`.
  - Đây là file `'self'`, nên **không phải sửa CSP** (`script-src 'self'` cấm script nội tuyến; đó là lý do không viết thẳng vào HTML).
  - Chạy được ở cả Vite dev, `frontendStatic` của backend và nginx.
- `body` thêm màu tối: `dark:bg-[#030508]`, trùng nền khách `--nike-dark`. Chế độ sáng giữ `bg-gray-50` như cũ.

### C. Nếu buộc phải hiện chờ thì hiện đúng màu
- `RouteFallback` (lần đầu mở thẳng một trang lazy, khi không có "trang cũ" để giữ) đổi sang `min-h-screen` với nền theo theme, thay cho khối chữ trên nền trắng.

### D. Tải trước các trang chính của khách
- `scheduleCustomerPrefetch()`, cùng kiểu với `adminPrefetch.js`:
  - Gọi một lần khi rảnh, sau khi header khách đã hiện.
  - Tải trước Đặt sân, Cửa hàng, Thi đấu, Giỏ hàng (~18 KB gzip tổng, đã đo từ bản build). Nếu là khách đã đăng nhập thì thêm Lịch của tôi và Tài khoản.
  - Bỏ qua khi bật Data Saver hoặc mạng 2G.
- Nhờ vậy, phần lớn lần bấm sau đó không còn phải chờ tải.

**Không làm:** không gộp lại thành một bundle lớn (giữ tách chunk), không dựng lại cấu trúc route của khách thành layout lồng nhau. Lớp A đã đạt cùng hiệu quả mà không phải chạm vào ~20 trang.

## 3. Test

- **Vitest** (hàm thuần): bộ đếm `lazyPage` (tăng/giảm, lỗi tải vẫn giảm, ngưỡng 120 ms); chọn danh sách tải trước theo vai trò và theo Data Saver; `theme-init` (mặc định tối, `light` thì bỏ lớp, `localStorage` hỏng vẫn chạy).
- **Đo lại bằng `probe-flash.js`**, trước/sau, laptop + điện thoại, mạng thật + mạng chậm giả lập, theme tối **và** sáng, khách vãng lai / khách đăng nhập / nhân viên. Kỳ vọng:
  - **0 khung nền sáng** ở chế độ tối.
  - Header không biến mất.
  - Thanh tiến trình chỉ xuất hiện ở mạng chậm.
- **F5 / mở thẳng đường dẫn**: chụp liên tục từ lúc bắt đầu tải (CDP screencast), không có khung trắng ở chế độ tối.
- **Hồi quy:**
  - Quét lại 180 lượt trang (5 vai × 2 khổ).
  - Kịch bản đặt sân U1–U5 của báo cáo 64: khách vãng lai chọn ô → đăng nhập → khôi phục → đặt; nhân viên duyệt; chuông; điện thoại.
  - `?filter` ở Cửa hàng; cuộn về đầu trang khi đổi trang, không cuộn khi Back/Forward.
- **Toàn bộ bộ tự động** (backend, bảo mật, Vitest, service, ESLint, build, `docs:build`, ranh giới), vì `index.html` và cấu hình router đổi.
- Kiểm CSP trên bản build chạy sau backend (`NODE_ENV=production`): console không có vi phạm khi nạp `theme-init.js`.

## 4. Câu hỏi cần bạn chốt (đề xuất mặc định in đậm)

- **Q1. Phạm vi:** **làm cả bốn lớp A–D** / chỉ B + C (nhanh hơn, nhưng vẫn còn một chớp *tối* và vẫn mất header lúc chờ).
- **Q2. Thanh tiến trình:** **có, vạch mảnh trên cùng, chỉ hiện khi chờ > 120 ms** / không có.
- **Q3. Tải trước:** **cho mọi người (4 trang chính, ~18 KB gzip), thêm 2 trang khi khách đã đăng nhập, tôn trọng Data Saver** / chỉ khi đã đăng nhập / không tải trước.
- **Q4. Nhánh:** **cắt từ backup hiện tại, độc lập với nhánh 65** / chồng lên nhánh 65.
- **Q5. CLAUDE.md:** **thêm 1–2 dòng** (router bật `v7_startTransition`, đừng tắt; trang lazy mới phải dùng `lazyPage`; `theme-init.js` chạy trước React) / không sửa.
- **Q6. Báo cáo:** **`66-ket-qua-…md` kèm ảnh trước/sau và bảng số khung hình** / chỉ tóm tắt.

## 5. Thứ tự và tiêu chuẩn xong

1. B + C (nhỏ, an toàn) → đo lại.
2. A (transition + thanh tiến trình) → đo lại + hồi quy luồng đặt sân.
3. D (tải trước) → đo lại.
4. Toàn bộ bộ tự động + quét 180 lượt → báo cáo 66 kèm ảnh → **chờ bạn duyệt rồi mới merge** vào backup (`--no-ff`).

Xong khi: ở chế độ tối, chuyển giữa mọi trang phía khách và thi đấu **không còn khung nền sáng nào** và header không biến mất; F5 không chớp trắng; chế độ sáng không bị đổi màu; mọi bộ test xanh; không có vi phạm CSP.

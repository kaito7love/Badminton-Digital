# Kết quả kế hoạch 66 — Bỏ màn hình trắng khi chuyển trang

Nhánh: `fix/ke-hoach-66-man-hinh-trang` (cắt từ `backup/main-truoc-giai-doan-a` @ `75b8d71`, độc lập với nhánh 65). Kế hoạch: `66-ke-hoach-man-hinh-trang-khi-chuyen-trang.md`, duyệt theo đề xuất mặc định Q1–Q6.
Trạng thái: **xong, chờ bạn duyệt để merge**. Chưa merge, chưa push.

## 1. Tóm tắt

| | Trước | Sau |
|---|---|---|
| Chuyển trang phía khách, chế độ tối, mạng máy này | 6–14 khung nền gần trắng `rgb(249,250,251)`, mất header | **0** |
| Cùng thao tác, mạng chậm giả lập (150 ms, 200 KB/s) | 21–54 khung (~0,35–0,9 s) màn "⏳ Đang tải trang…" trắng, mất header | **0**: trang cũ đứng yên, vạch tiến trình mảnh ở mép trên |
| F5 / mở thẳng đường dẫn, chế độ tối, mạng chậm | **70 khung (~2,4 s) nền sáng** trước khi React dựng xong | **0**: tối ngay từ khung đầu |
| Chế độ sáng | nền sáng (đúng) | không đổi |
| Phía quản trị | không trắng | vẫn không trắng, thêm vạch tiến trình khi trang chưa tải trước (Hộp thông báo) |
| Bộ tự động | 2.423 | **2.437 / 2.437** xanh (+14 ca mới) |
| Quét 180 lượt trang + luồng đặt sân U1–U5 | — | không có gì mới hỏng; U1–U5 xanh, 0 lỗi console |

## 2. Nguyên nhân (nhắc lại ngắn)
- Phía khách, mọi trang đều tải lười. Khi mã trang chưa có, `<Suspense>` ở **gốc** `AppRoutes` thay **cả màn hình** (cả header và nền tối do layout từng trang tự vẽ) bằng "⏳ Đang tải trang…".
- Bên dưới là `<body class="bg-gray-50">`, gần trắng **kể cả ở chế độ tối**.
- Khi F5, lớp `dark` chỉ được gắn sau khi React chạy, nên cả quãng tải JS trang cũng trắng.
- Phía quản trị không bị vì `SidebarLayout` có `Suspense` riêng quanh `<Outlet/>` và đã tải trước sẵn.

## 3. Thay đổi

| Lớp | File | Việc |
|---|---|---|
| A | `frontend/src/routes/AppRoutes.jsx` | `BrowserRouter future={{ v7_startTransition: true }}`: chuyển trang chạy trong `startTransition`, React **giữ trang cũ** khi trang mới còn đang tải mã. Thêm `<RouteProgressBar />`. 28 trang chuyển sang `lazyPage`. |
| A | `frontend/src/features/competition/routes.jsx` | 24 trang thi đấu chuyển sang `lazyPage`. |
| A | `frontend/src/routes/pageLoadStore.js`, `lazyPage.js`, `RouteProgressBar.jsx` (mới) | Bộ đếm "đang tải mã trang" (thuần JS) → vạch emerald 3 px trên cùng, **chỉ hiện khi chờ > 120 ms**. Có `prefers-reduced-motion`. |
| A | `frontend/src/index.css` | Keyframes cho vạch tiến trình. |
| B | `frontend/public/theme-init.js` (mới), `frontend/index.html` | Gắn `dark` lên `<html>` **trước lần vẽ đầu**. Đây là file riêng vì CSP `script-src 'self'` cấm script nội tuyến, nên **không phải sửa CSP**. Thêm `dark:bg-[#030508] dark:text-slate-100` cho `body`. |
| C | `AppRoutes.jsx` | `RouteFallback` phủ cả màn hình bằng nền theo theme (chỉ còn hiện khi mở thẳng một trang lazy). |
| D | `frontend/src/routes/customerPrefetch.js` (mới), `components/site/SiteHeader.jsx` | Tải trước khi rảnh: Đặt sân, Cửa hàng, Thi đấu (khi tính năng bật), Giỏ hàng; khách đã đăng nhập thêm Lịch của tôi, Tài khoản. Bỏ qua khi bật Data Saver hoặc mạng 2G. |
| D | `frontend/src/routes/adminPrefetch.js` | Xuất `requestIdle` / `cancelIdle` / `shouldSkipPrefetch` / `connectionSaysSkip` để dùng lại; hành vi không đổi. |
| Test | `frontend/src/routes/pageTransition.test.js` (mới) | 14 ca Vitest (xem §5). |
| Q5 | `CLAUDE.md` | Thêm một đoạn ở "Frontend structure": `lazyPage` bắt buộc, không tắt `v7_startTransition`, `theme-init.js`, `customerPrefetch.js`. |

Không đổi backend, API, CSP, nginx.

## 4. Đo trước / sau

Đo bằng `probe-flash.js`: ghi **từng khung hình** (requestAnimationFrame) từ lúc bấm menu. Mỗi khung ghi màu nền nhìn thấy ở giữa màn hình, header có **đang hiện** không, có màn "Đang tải trang" không, có vạch tiến trình không. Trước = bản backup (:5095); sau = nhánh này (:5097). Cả hai là bản build production, `NODE_ENV=production`, Chrome thật.

Ghi chú phương pháp:
- Lần đo đầu, cột "mất header" luôn ra 0, vì React **ẩn** trang cũ bằng `display:none` chứ không gỡ khỏi DOM. Tôi đổi sang kiểm "đang nhìn thấy" (`getClientRects()`) rồi đo lại cả hai bản.
- Phép đo "sau" có hai lượt: **có** tải trước (lớp D, đúng như người dùng thật) và **tắt** tải trước bằng cách giả lập Data Saver. Lượt thứ hai buộc trang mới phải tải mã thật, để kiểm riêng lớp A.

### 4.1 Số khung hình nền sai màu (chế độ tối: khung sáng; chế độ sáng: khung tối)

| Vai / mạng / theme / khổ | Trang | Trước | Sau (có tải trước) | Sau (tắt tải trước) |
|---|---|---|---|---|
| Khách vãng lai / nhanh / tối / laptop | Đặt sân · Thi đấu · Giỏ | 6 · 12 · 6 | 0 · 0 · 0 | 0 · 0 · 0 (vạch tiến trình: 0 · 10 · 0 khung) |
| Khách vãng lai / chậm / tối / laptop | Đặt sân · Thi đấu · Giỏ | 23 · 52 · 42 | 0 · 0 · 0 | 0 · 0 · 0 (vạch: 14 · 32 · 15) |
| Khách / chậm / tối / **điện thoại 390** | Đặt sân · Thi đấu · Giỏ | 21 · 54 · 42 | 0 · 0 · 0 | 0 · 0 · 0 (vạch: 14 · 38 · 18) |
| Khách / chậm / **sáng** / laptop | Đặt sân · Thi đấu · Giỏ | 0 · 0 · 0 | 0 · 0 · 0 | 0 · 0 · 0 |
| Nhân viên / chậm / tối / laptop | Đặt lịch · Khách hàng · Lịch sử · Hộp thông báo | 0 · 0 · 0 · 0 | 0 · 0 · 0 · 0 (vạch ở Hộp thông báo: 4) | — |

**Số khung "mất header"** ở phía khách (trước) đúng bằng số khung trắng ở trên: 6–54 khung/lần. **Sau: 0 ở mọi trường hợp.** Màn "⏳ Đang tải trang…": trước 6–62 khung/lần, **sau 0**. Ở chế độ sáng trước đây cũng mất header 38–62 khung/lần khi mạng chậm (chỉ không "trắng" vì nền vốn sáng); sau cũng 0.

### 4.2 F5 / mở thẳng đường dẫn (`probe-shot66.js`, `/shop`, tối, mạng chậm, không dùng cache)

| | Trước | Sau |
|---|---|---|
| Khung vẽ ra trước khi React dựng xong | 70 (~2,4 s) | 70 (~2,4 s); thời gian tải không đổi |
| …trong đó nền sáng | **70** | **0** |
| `html.dark` ngay khung đầu | false | **true** |

### 4.3 Ảnh

Đúng lúc đang chờ tải mã trang Thi đấu (bấm từ Cửa hàng, mạng chậm, không tải trước):

![Trước: cả màn hình thành "Đang tải trang" trên nền trắng, mất header](66-anh/truoc-dang-cho-thidau.png)
![Sau: trang Cửa hàng đứng yên, vạch tiến trình xanh ở mép trên](66-anh/sau-dang-cho-thidau.png)

F5 ở chế độ tối, chụp 250 ms sau khi bắt đầu tải (React chưa dựng xong):

![Trước: trắng](66-anh/truoc-f5-som.png)
![Sau: tối ngay](66-anh/sau-f5-som.png)

## 5. Test

### 5.1 Vitest mới (`routes/pageTransition.test.js`, 14 ca)
- `pageLoadStore`: tăng/giảm và báo người nghe; tải lỗi vẫn trừ bộ đếm và vẫn ném lỗi cho `React.lazy`; nhiều trang song song; huỷ đăng ký; ngưỡng 80–200 ms.
- `customerPrefetchKeys`: khách vãng lai / nhân viên 4 trang; khách đăng nhập 6 trang; thi đấu tắt thì không tải trang thi đấu. `connectionSaysSkip`: Data Saver, 2G.
- `public/theme-init.js` chạy thật trong hộp cát: mặc định tối; `light` không gắn `dark`; `localStorage` ném lỗi vẫn chạy; `index.html` nạp nó trong `<head>`, trước `main.jsx`, và `body` có `dark:bg-[#030508]`.

### 5.2 Toàn bộ bộ tự động (cùng máy, cùng MySQL)

| Bộ | Kết quả |
|---|---|
| Backend Jest | 72 bộ, **1059 / 1059** |
| Tầng bảo mật (DB mới `bd_full_fix66_test`) | 13 bộ, **262 / 262** |
| Frontend Vitest | 53 file, **669 / 669** (655 + 14) |
| Competition-service (in-band) | 29 bộ, **447 / 447** (1552 s) |
| **Tổng** | **2.437 / 2.437** |
| ESLint backend / service / frontend | 0 / 0 / 0 lỗi (21 cảnh báo FE, không thêm) |
| Build | đạt; `dist/theme-init.js` có mặt, `index.html` giữ `<script src="/theme-init.js">` trước bundle |
| `docs:build` / ranh giới service | 136 route khớp / đạt |

### 5.3 Hồi quy trên trình duyệt (:5097)
- **CSP thật:** `theme-init.js` được backend phục vụ `200 application/javascript`, `Cache-Control: no-cache`, dưới `Content-Security-Policy: … script-src 'self'`. Cả 180 lượt quét không có dòng "Refused to execute" nào.
- **Luồng đặt sân U1–U5** (kịch bản của báo cáo 64), tất cả ✅, 0 lỗi console / ngoại lệ:
  - U1: khách vãng lai chọn ô → đăng nhập → quay lại `/dat-san`, lựa chọn được khôi phục → xác nhận → `POST /bookings` 201 → DB `pending`. Đây là luồng dễ vỡ nhất khi chuyển sang transition, và vẫn chạy.
  - U2: nhân viên duyệt → `confirmed`.
  - U3: chuông của khách.
  - U4: admin `/audit` + `/settings`.
  - U5: điện thoại 390 px.
- **Cuộn trang và bộ lọc** (`probe-nav66.js`, so cũ/mới):

  | Hành vi | Trước | Sau |
  |---|---|---|
  | Đang ở cuối `/thi-dau`, bấm "Cửa hàng" ở chân trang | cuộn về 0 | cuộn về 0 (giống) |
  | Bấm chip "Vợt cầu lông" ở Cửa hàng (đang cuộn 300 px) | lọc còn 2 SP, không cuộn về đầu | giống |
  | Back về `/thi-dau` (đã rời ở 1547 px) | 0 | **441 px** |

  Dòng cuối là khác biệt duy nhất. Theo quy ước trong CLAUDE.md, Back/Forward **không** ép cuộn; trình duyệt tự phục hồi vị trí cũ. Trước đây vị trí bị kẹp về 0 vì màn chờ làm trang co lại. Giờ trang cũ còn nguyên nên trình duyệt giữ được gần hơn: 441 px, vì trang Thi đấu chưa tải xong danh sách giải. **Tôi coi đây là cải thiện, không phải lỗi**, nhưng ghi lại để bạn biết.
- **Quét lại 180 lượt trang** (5 vai × 2 khổ): 0 lỗi 5xx, 0 ngoại lệ JS, 0 tràn ngang, 0 error boundary. 4xx và lỗi console **giống hệt báo cáo 64**: 2 × 401 ở `/players/:id` của khách vãng lai (T3) và 2 × Chrome chặn hộp `beforeunload` giả (T1). Hai lỗi này đã sửa ở nhánh 65; nhánh 66 cắt từ backup nên chưa có. Lượt "nhân viên `/my-bookings` ~49 s" vẫn còn: đó là hiện tượng của kịch bản quét (báo cáo 65 §6.1), không liên quan.

## 6. Giới hạn / chưa làm
- Tôi đo trên bản build production. Server dev Vite (:5173) chưa đo, nhưng cơ chế như nhau; ở dev, mã trang được biên dịch theo yêu cầu nên chờ lâu hơn, và vạch tiến trình sẽ hiện thường xuyên hơn.
- Khi chờ, vạch tiến trình là dấu hiệu duy nhất. Menu vẫn tô đậm mục cũ cho tới khi trang mới hiện, vì `location` của React chỉ đổi khi chuyển trang xong. Nếu muốn tô đậm ngay khi bấm thì phải làm thêm, ngoài phạm vi.
- Trang chủ vẫn được import tĩnh như trước (không tải lười), không đổi.
- Merge chung với nhánh 65: hai nhánh không chạm cùng file (65 sửa `CourtLayoutPage`, `PublicProfilePage`, `publicHub.js`, lockfile; 66 sửa `routes/`, `index.html`, `SiteHeader`, `index.css`, `CLAUDE.md`), nên dự kiến không xung đột. Tôi chưa thử merge.

## 7. Môi trường tạm (giữ tới khi bạn bảo dọn)

| Thứ | Ở đâu |
|---|---|
| Worktree nhánh 66 | `…/scratchpad/fix66-wt` |
| Backend :5097 + service :5197 | DB `bd_full_fix66_walk`, `comp_full_fix66_walk` (PID trong `f66walk-pids.json`) |
| DB test | `bd_full_fix66_test`, `comp_full_fix66_svc_test` |
| Môi trường của 64 (:5095/:5195) và 65 (:5096/:5196) | vẫn để nguyên |

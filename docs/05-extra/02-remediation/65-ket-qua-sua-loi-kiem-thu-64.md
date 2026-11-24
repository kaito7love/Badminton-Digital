# Kết quả kế hoạch 65 — Sửa ba phát hiện của báo cáo kiểm thử 64

Nhánh: `fix/ke-hoach-65-loi-kiem-thu-64` (cắt từ `backup/main-truoc-giai-doan-a` @ `75b8d71`). Kế hoạch: `65-ke-hoach-sua-loi-kiem-thu-64.md`, duyệt theo đề xuất mặc định Q1–Q6.
Trạng thái: **xong, chờ bạn duyệt để merge** — chưa merge, chưa push.

## 1. Tóm tắt

| Mục | Kết quả |
|---|---|
| **M1 ← T1** Sơ đồ mặt bằng cho quản lý | ✅ Quản lý mở được trang, tiêu đề đúng tên chi nhánh, lưu vào đúng file chi nhánh của mình; hết hộp "Rời trang?" giả; khi thật sự có thay đổi chưa lưu thì vẫn hỏi. Admin không đổi hành vi. |
| **M2 ← T2** Thư viện có lỗ hổng | ✅ `npm audit --omit=dev`: **0 mục high** ở cả ba nơi (trước: 1 / 1 / 2). Chỉ `package-lock.json` đổi, `package.json` giữ nguyên. |
| **M3 ← T3** Hồ sơ người chơi công khai | ✅ Khách vãng lai không còn gọi 2 API bị 401; có dòng "Đăng nhập để xem thống kê…", bấm vào thì đăng nhập xong quay về đúng hồ sơ và thấy đủ thống kê. |
| Bộ tự động | ✅ **2.436 / 2.436** ca xanh (báo cáo 64: 2.423; +13 ca mới); ESLint 0 lỗi ở cả ba nơi; build, `docs:build`, ranh giới service đều đạt. |
| Quét lại 180 lượt trang | ✅ 0 lỗi 5xx, **0 phản hồi 4xx** (trước: 2 lượt), **0 lỗi console** (trước: 4 lượt), 0 ngoại lệ JS, 0 tràn ngang. |
| Đính chính báo cáo 64 | Lượt "nhân viên `/my-bookings` ~49 s" **không phải do MySQL bận** như báo cáo 64 viết. Nó lặp lại đúng lượt đó 3/3 lần, và là hiện tượng của **kịch bản quét**, không phải của ứng dụng (xem §6.1). |

## 2. Thay đổi

| File | Việc |
|---|---|
| `frontend/src/pages/Courts/courtLayoutState.js` (mới) | `resolveLayoutBranch` (admin: chi nhánh đang chọn → chi nhánh gốc; vai khác: **luôn** chi nhánh của tài khoản — Q1), `isLayoutDirty` (chưa tải xong thì không tính "chưa lưu"), `layoutSnapshot`. |
| `frontend/src/pages/Courts/courtLayoutState.test.js` (mới) | 12 ca Vitest: admin có/không chọn, admin chọn chi nhánh khác khi danh sách chưa về, quản lý, quản lý còn sót khoá chi nhánh của admin cũ, `user_info` rút gọn, không gắn chi nhánh, id dạng chuỗi; dirty trước tải / sau tải / sau kéo / sau lưu. |
| `frontend/src/pages/Courts/CourtLayoutPage.jsx` | Dùng hai hàm trên; tải theo `branchId` đã giải; xoá bản chụp khi bắt đầu tải lại; tài khoản không gắn chi nhánh thì báo rõ thay vì quay mãi. |
| `frontend/src/features/competition/lib/publicHub.js` (+ test) | `canLoadPlayerActivity(user)` + 1 ca Vitest. |
| `frontend/src/features/competition/pages/public/PublicProfilePage.jsx` | Chỉ gọi `stats`/`matches` khi đã đăng nhập; khách vãng lai thấy dòng mời đăng nhập (giữ `from` để quay lại — Q2). |
| `backend/`, `frontend/`, `services/competition-service/` `package-lock.json` | `npm audit fix` không `--force` (Q3). |

Không đổi backend (mã), không migration, không đổi API, không đổi `CLAUDE.md` (Q6).

## 3. M2 — thư viện

| Nơi | Gói đã nâng (trong lockfile) | `--omit=dev` trước → sau |
|---|---|---|
| backend | `body-parser` 1.20.8 → 1.20.9, `nodemailer` 10.1.1 → 10.6.1; dev: `js-yaml` 3.15.2, `brace-expansion` 5.1.0, `minimatch` 10.2.6 (qua `nodemon`) | 10 (1 high) → **8 (0 high)** |
| frontend | `follow-redirects` 1.16.0 → 1.16.3; dev: `nanoid` 3.3.20, `postcss` 8.5.33, `postcss-selector-parser` 6.1.6, `source-map-js` 1.2.4 | 3 (1 high) → **2 (0 high)** |
| competition-service | `body-parser` 1.20.8 → 1.20.9, `multer` 2.4.0 → 2.5.0, `qs` 6.16.2, `fast-uri` 3.1.9 | 11 (2 high) → **7 (0 high)** |

**Còn lại (đúng như Q3, để kế hoạch riêng):** chỉ sửa được bằng đổi bản lớn — `react-router-dom` 7 (frontend, moderate); `sequelize`/`sequelize-cli`/`exceljs` và các gói con `glob`, `minimatch`, `uuid`, `editorconfig`, `js-beautify` (moderate; npm còn gợi ý *hạ* bản — sai). Riêng công cụ dev của frontend: `vitest` 2 / `vite` 5 / `tinypool` báo **critical/high** — chỉ ảnh hưởng máy dev khi bật Vitest UI hoặc dev server mở ra mạng, không vào bản build; cần `vitest` 5 + `vite` 8 (đổi bản lớn) → đề xuất gộp vào kế hoạch nâng công cụ riêng.

**Thử thật đường `body-parser`:** gửi body JSON nén gzip vào `POST /auth/login` trên bản sửa (:5096): hợp lệ → 200 (giải nén đúng, đăng nhập được); gzip + 64 KB byte thừa → 400 sau 26 ms, server vẫn sống. Bản cũ (:5095) cho kết quả y hệt với phép thử này — tức phép thử chỉ chứng minh **nâng cấp không làm hỏng** đường gzip; nó không tái hiện được lỗ hổng DoS gốc (cần payload riêng, tôi không dựng).

## 4. Bộ test tự động

Chạy trên lockfile **đã nâng** (sau M2), cùng máy, cùng MySQL với báo cáo 64.

| Bộ | Báo cáo 64 | Lần này |
|---|---|---|
| Backend Jest | 72 bộ, 1059 | 72 bộ, **1059 / 1059** |
| Tầng bảo mật (`test:security`, DB mới `bd_full_fix65_test` đã migrate + seed) | 13 bộ, 262 | 13 bộ, **262 / 262** |
| Frontend Vitest | 52 file, 655 | 53 file, **668 / 668** (+12 `courtLayoutState`, +1 `publicHub`) |
| Competition-service (in-band, DB `comp_full_fix65_svc_test`) | 29 bộ, 447 | 29 bộ, **447 / 447** (1424 s) |
| **Tổng** | 2.423 | **2.436** |
| ESLint backend / service / frontend | 0 / 0 / 0 lỗi (21 cảnh báo FE) | 0 / 0 / 0 lỗi (21 cảnh báo FE, không thêm) |
| `npm run build` | đạt | đạt |
| `docs:build` | 136 route khớp | 136 route khớp, `openapi.yaml` không đổi |
| `check-boundaries` | đạt | đạt (128 file service, 246 file app chính) |

Ghi chú trung thực: lần chạy đầu tầng bảo mật đỏ 245/262 vì **kịch bản của tôi** migrate DB test bằng `NODE_ENV=test` mà quên `DB_NAME_TEST` (CLI tìm `badminton_digital_management_test`, không có) → DB test trống. Migrate + seed lại đúng cách rồi chạy lại: 262/262. Không liên quan mã sửa.

## 5. Đi thật trên Chrome (bấm chuột thật, :5096, `NODE_ENV=production`, bản build)

| # | Kịch bản | Kết quả |
|---|---|---|
| M1-1 | Quản lý `manager.q3` mở **Sơ Đồ Mặt Bằng** (laptop) | ✅ tải xong; tiêu đề "Sơ đồ mặt bằng — Chi nhánh Quận 3" |
| M1-2 | Rời trang khi chưa sửa | ✅ **không** có hộp "Rời trang?" (trước: có) |
| M1-3 | Kéo một sân → "Chưa lưu" → "↺ Khôi phục" | ✅ hiện rồi mất đúng |
| M1-4 | Kéo sân rồi rời trang | ✅ **có** hộp `beforeunload` (bảo vệ thật vẫn còn) |
| M1-5 | Kéo sân → "Lưu bố cục" | ✅ `PUT /courts/layout` 200; `branch-2.json` (Quận 3) đổi, `branch-1.json` giữ nguyên; rời trang sau khi lưu không hỏi. Đã trả sơ đồ về như cũ. |
| M1-6 | Quản lý trên điện thoại 390 px | ✅ tải được, không cuộn ngang |
| M1-7 | Admin: chi nhánh gốc rồi đổi sang Quận 3 | ✅ "Chi nhánh chính" → "Chi nhánh Quận 3"; không hỏi giả |
| M1-8 | Nhân viên vào `/courts/layout` | ✅ bị chuyển về `/courts` như trước |
| M3-1 | Khách vãng lai mở hồ sơ từ `/rankings` | ✅ 0 lần gọi `stats`/`matches`, 0 phản hồi lỗi, 0 lỗi console; có dòng mời đăng nhập |
| M3-2 | Bấm "Đăng nhập" trên hồ sơ → đăng nhập khách | ✅ quay về đúng hồ sơ; `stats` 200, `matches` 200; hiện "Đối đầu với tôi", "Thống kê", "Trận gần đây" |
| M3-3 | Khách vãng lai trên điện thoại 390 px | ✅ 0 lỗi mạng, không cuộn ngang |

Lần chạy đầu có 3 ca đỏ do **kịch bản của tôi** chọn nhầm thẻ `h1` (logo "Digital Admin" ở thanh bên — bấm vào thì chuyển trang trong ứng dụng nên không có `beforeunload`); sửa bộ chọn sang tiêu đề trang thì cả 11 ca xanh. Mã sửa không đổi giữa hai lần chạy.

![Quản lý mở được sơ đồ, tiêu đề đúng chi nhánh](65-anh/m1-1-quan-ly-laptop.png)
![Kéo sân: hiện "Chưa lưu"](65-anh/m1-2-quan-ly-keo-san-chua-luu.png)
![Lưu xong: "Đã lưu ✓"](65-anh/m1-3-quan-ly-da-luu.png)
![Quản lý trên điện thoại](65-anh/m1-4-quan-ly-dien-thoai.png)
![Admin — chi nhánh gốc](65-anh/m1-5-admin-chi-nhanh-goc.png)
![Admin — đổi sang Quận 3](65-anh/m1-6-admin-doi-chi-nhanh.png)
![Khách vãng lai: dòng mời đăng nhập, không lỗi](65-anh/m3-1-khach-vang-lai.png)
![Khách đã đăng nhập: đủ thống kê và trận gần đây](65-anh/m3-2-khach-dang-nhap.png)
![Khách vãng lai trên điện thoại](65-anh/m3-3-khach-vang-lai-dien-thoai.png)

## 6. Quét lại 180 lượt trang (5 vai × 2 khổ, cùng kịch bản báo cáo 64)

Cùng kịch bản `sweep.js` của báo cáo 64, chạy trên bản sửa (:5096, bản build, `NODE_ENV=production`).

| Chỉ số | Báo cáo 64 | Lần này |
|---|---|---|
| Số lượt | 180 | 180 |
| Phản hồi 5xx / lỗi mạng | 0 / 0 | 0 / 0 |
| Phản hồi 4xx | 2 lượt (khách vãng lai `/players/:id`: `stats` 401, `matches` 401) | **0** |
| Lỗi console | 4 lượt (2 × 401 ở trên; 2 × Chrome chặn hộp `beforeunload` giả ở `/courts/layout` và `/bookings` của quản lý) | **0** |
| Ngoại lệ JS / error boundary / tràn ngang | 0 / 0 / 0 | 0 / 0 / 0 |
| Chuyển hướng theo quyền | đúng | đúng (không đổi) |
| Lượt tải > 5 s | 2 (nhân viên `/my-bookings` laptop 49 s; quản lý `/history` 7 s) | 1 (nhân viên `/my-bookings` laptop 49,6 s, xem §6.1) |

### 6.1 Lượt "49 giây" — tìm ra nguyên nhân, không phải lỗi ứng dụng

- **Lặp lại 3/3 lần** (báo cáo 64; lần quét này; quét riêng vai nhân viên): luôn đúng lượt nhân viên → `/my-bookings` ở khổ laptop, ngay sau `/settings` ở khổ điện thoại, 47,6–49,8 s. Báo cáo 64 kết luận là "MySQL bận vì bộ test service chạy song song" — **sai**. Lần này bộ test service đã chạy xong mà vẫn còn.
- **Đo chi tiết** (`probe-slow2.js`): yêu cầu tải trang `GET /my-bookings` nằm chờ **48 s** trước khi được gửi đi. Trước bước đó có đúng **6 kết nối** đang mở tới backend, bằng giới hạn 6 kết nối/máy chủ của Chrome với HTTP/1.1. Các kết nối này là luồng SSE `/api/v1/realtime/stream` của **những trang đã rời** trong chuỗi quét (đã mở 60–70 s). Hết một luồng cũ thì yêu cầu mới được đi.
- **Người dùng thật không gặp** (`probe-slow3.js`, nhân viên, laptop):
  - Bấm menu chuyển trang 15 lần: mỗi lần ~1,7 s; EventSource mở 8 / đóng 7, chỉ còn đúng luồng của trang đang xem (`realtimeClient` đóng luồng khi unmount).
  - F5 liên tục 9 lần trên `/courts`: mỗi lần 191–221 ms, số kết nối không tăng dồn.
- **Kết luận:** chỉ xảy ra khi kịch bản tải hẳn trang liên tục **kèm đổi giả lập điện thoại ↔ laptop** (`Emulation.setDeviceMetricsOverride` + touch). Trong điều kiện đó Chrome headless giữ luồng SSE của trang cũ lâu hơn bình thường. Tôi không đào sâu vì sao Chrome làm vậy (ngoài phạm vi ứng dụng). Trình duyệt tới bản demo Render qua Cloudflare thường dùng HTTP/2, vốn không có giới hạn 6 kết nối (tôi chưa đo trên bản live).
- Không sửa gì trong ứng dụng vì chuyện này.

## 7. Chưa làm / giới hạn

- Không có test render (`react-dom/server`) cho trạng thái khách vãng lai của hồ sơ như kế hoạch ghi: trang tải dữ liệu bất đồng bộ nên bản render phía server chỉ ra vòng quay "Đang tải…". Thay bằng test hàm thuần + đi thật Chrome (M3-1…3).
- Phép thử gzip không tái hiện lỗ hổng DoS gốc (xem §3).
- Công cụ dev frontend (`vitest`/`vite`) còn cảnh báo critical/high — cần đổi bản lớn, ngoài phạm vi Q3.
- Vẫn chưa kiểm: newman, k6, đường Docker/nginx, VNPay/SMTP/Sentry thật (như báo cáo 64).

## 8. Môi trường tạm (giữ tới khi bạn bảo dọn — Q5)

| Thứ | Ở đâu |
|---|---|
| Worktree nhánh sửa | `…/scratchpad/fix65-wt` |
| Backend :5096 + service :5196 | DB `bd_full_fix65_walk`, `comp_full_fix65_walk` |
| DB test | `bd_full_fix65_test`, `comp_full_fix65_svc_test` |
| Môi trường báo cáo 64 | :5095/:5195, `bd_full_walk`, `comp_full_walk`, `bd_full_test`, `comp_full_svc_test`, worktree `full-wt` — vẫn để nguyên |

## 9. Merge (Q4, chờ bạn duyệt)

Thứ tự đề xuất: merge `test/kiem-thu-toan-he-thong` (báo cáo 64) vào backup trước, rồi `fix/ke-hoach-65-loi-kiem-thu-64`, cả hai `--no-ff`. Không đụng `main`, không push.

# Kế hoạch 65 — Sửa ba phát hiện của đợt kiểm thử toàn hệ thống (báo cáo 64)

Nhánh: `fix/ke-hoach-65-loi-kiem-thu-64` (cắt từ `backup/main-truoc-giai-doan-a` @ `75b8d71`). Chỉ merge vào backup, không đụng `main`, không push.
Trạng thái: **đã duyệt theo đề xuất mặc định Q1–Q6 và đã làm** — kết quả ở `65-ket-qua-sua-loi-kiem-thu-64.md`.

Nguồn: `64-ket-qua-kiem-thu-toan-he-thong.md` §5 (nằm ở nhánh `test/kiem-thu-toan-he-thong` @ `edffab8`, chưa merge).

## Tóm tắt

| Mục | Mức | Việc | Phạm vi |
|---|---|---|---|
| **M1 ← T1** | 🟠 | Trang "Sơ Đồ Mặt Bằng" chạy được với quản lý chi nhánh, hết cảnh báo "chưa lưu" giả | 1 trang frontend + 1 module thuần |
| **M2 ← T2** | 🟡 | Nâng các thư viện có lỗ hổng đã có bản vá (không phá vỡ) | chỉ `package-lock.json` ở 3 nơi |
| **M3 ← T3** | 🟢 | Hồ sơ người chơi công khai không gọi API cần đăng nhập khi là khách vãng lai | 1 trang frontend |

Không đổi backend, không migration, không đổi API.

---

## M1 — Sơ đồ mặt bằng cho quản lý chi nhánh (T1)

**Hiện trạng (đã đọc mã):** `pages/Courts/CourtLayoutPage.jsx` chỉ tải khi có `selectedBranchId` từ `BranchContext`, mà giá trị này **chỉ admin có** (bộ chọn chi nhánh) → với `branch_manager` trang kẹt ở "⏳ Đang tải sơ đồ…" mãi. Trong lúc kẹt, `dirty` so trạng thái mặc định với ảnh chụp rỗng `''` nên luôn `true` → trình duyệt hỏi "Rời trang?" dù chưa sửa gì. Tiêu đề lấy tên chi nhánh từ `branches` (cũng chỉ admin có) → quản lý sẽ thấy "Sơ đồ mặt bằng — …". Backend đã đúng sẵn: `PUT /courts/layout` cho `admin` + `branch_manager` và lưu theo `req.branchId` (quản lý luôn là chi nhánh của mình). Đã rà mọi chỗ dùng `selectedBranchId` khác: chỉ trang này thiếu dự phòng (`BookingsPage`/`CourtsPage` dùng nó cho SSE, nơi `null` = chi nhánh của mình; `PosTab`, `SessionsPage`, `TournamentFormPage` đã có dự phòng).

**Sửa:**
1. Module thuần mới `pages/Courts/courtLayoutState.js` (Vitest):
   - `resolveLayoutBranch({ isAdmin, selectedBranchId, branches, user })` → `{ branchId, branchName }`.
     Admin: chi nhánh đang chọn, rơi về chi nhánh gốc. Quản lý: **luôn** `user.employee.branchId`, tên lấy từ `user.employee.branch.name` (đã có sẵn trong `/auth/me`). Không có chi nhánh → `branchId: null`.
   - `isLayoutDirty(current, savedSnapshot)` → `false` khi chưa tải xong (`savedSnapshot` rỗng), còn lại so JSON như hiện nay.
2. `CourtLayoutPage.jsx` dùng hai hàm trên; không có chi nhánh thì hiện thông báo rõ ("Tài khoản chưa gắn chi nhánh") thay vì quay mãi.
3. Không đổi gì ở backend, `BranchContext`, menu hay quyền.

**Test:**
- Vitest cho `courtLayoutState.js`: admin có/không chọn, quản lý, quản lý có khoá `admin_selected_branch_id` cũ còn sót, thiếu `employee`, dirty trước/sau khi tải, sau khi lưu.
- Đi thật Chrome (laptop 1366 + điện thoại 390), quản lý `manager.q3`: trang tải, tiêu đề đúng tên chi nhánh; rời trang khi chưa sửa → **không** có hộp thoại; kéo một sân → "Chưa lưu" → rời trang → **có** hộp thoại; "↺ Khôi phục" về đúng; "Lưu bố cục" → `PUT /courts/layout` 200 → sơ đồ công khai của **đúng chi nhánh Q3** trên `/dat-san` đổi theo, chi nhánh khác không đổi. Admin đi lại cùng các bước (hồi quy) + đổi chi nhánh. Nhân viên vẫn không vào được trang (chuyển hướng như cũ).

## M2 — Thư viện có lỗ hổng (T2)

**Hiện trạng (`npm audit --omit=dev`, đo lại hôm nay):** sửa được **không cần `--force`**:

| Nơi | Gói | Mức |
|---|---|---|
| backend | `body-parser` (qua `express`), `nodemailer` | high, moderate |
| frontend | `follow-redirects` (qua `axios`) | high |
| competition-service | `body-parser`, `multer` (qua `express-openapi-validator`), `qs`, `fast-uri` | high ×2, moderate ×2 |

Phần còn lại npm chỉ đề xuất bằng cách **đổi bản lớn** (`react-router-dom` 7, `sequelize`/`sequelize-cli`/`exceljs` — npm còn gợi ý *hạ* bản, rõ là sai) → **để nguyên**, như đã chấp nhận ở vòng bảo mật trước.

**Sửa:** `npm audit fix` (không `--force`) ở `backend/`, `frontend/`, `services/competition-service/`. Kỳ vọng chỉ `package-lock.json` đổi; nếu `package.json` phải đổi khoảng phiên bản (vd. `nodemailer`) thì ghi rõ trong báo cáo. Docker/Render dùng `npm ci` từ lockfile nên tự theo.

**Test:** chạy lại **toàn bộ** bộ tự động như báo cáo 64 (backend Jest, tầng bảo mật trên DB test mới, Vitest, competition-service in-band, ESLint ×3, build, `docs:build`, `check-boundaries`); thêm một phép thử thật gửi body JSON nén gzip vào API (đường đi `body-parser`) và một phép gửi email thử qua nodemailer với SMTP giả cục bộ nếu đã có test sẵn; so số `npm audit` trước/sau.

## M3 — Hồ sơ người chơi công khai (T3)

**Hiện trạng:** `features/competition/pages/public/PublicProfilePage.jsx` luôn gọi `players/:id/stats` và `players/:id/matches`; hai API này service yêu cầu đăng nhập → khách vãng lai nhận **401** (2 dòng đỏ ở console), trang vẫn hiện đúng vì lỗi bị nuốt.

**Sửa:** chỉ gọi hai API đó khi đã đăng nhập; khách vãng lai thấy một dòng "Đăng nhập để xem thống kê và các trận gần đây" kèm liên kết `/login` (giữ `from` để quay lại đúng hồ sơ). Không mở API này ra công khai (sẽ phải bàn lại quyền riêng tư `publicRef` — ngoài phạm vi).

**Test:** Vitest cho điều kiện tải (hàm thuần nhỏ); render `react-dom/server` cho trạng thái khách vãng lai; đi thật Chrome: khách vãng lai → 0 phản hồi 4xx, 0 lỗi console; đăng nhập khách → vẫn thấy thống kê + trận như trước; bấm liên kết đăng nhập → quay về đúng hồ sơ.

---

## Cách kiểm và môi trường

- Môi trường tạm **mới** dựng từ nhánh sửa, cổng riêng (backend :5096, service :5196), DB riêng `bd_full_fix65_walk` / `comp_full_fix65_walk` / `bd_full_fix65_test` — không đụng môi trường của báo cáo 64 (:5095/:5195) hay server của phiên khác.
- Cuối đợt: quét lại cả 180 lượt trang (5 vai × 2 khổ) bằng kịch bản của báo cáo 64 để chắc không hỏng chỗ khác; kỳ vọng 0 lỗi 5xx, 0 ngoại lệ JS, và lần này **0 phản hồi 4xx ngoài ý muốn**.
- Báo cáo kết quả: `65-ket-qua-sua-loi-kiem-thu-64.md` + ảnh trong `65-anh/` (ảnh nằm trong file, không gửi rời).

## Câu hỏi cần bạn chốt (đề xuất mặc định in đậm)

- **Q1** — Với quản lý chi nhánh, trang sơ đồ dùng chi nhánh nào? **Luôn chi nhánh của tài khoản** (khớp với việc backend chỉ cho lưu vào chi nhánh đó) / hay theo mẫu `selectedBranchId || chi nhánh gốc` như các trang khác.
- **Q2** — Khách vãng lai ở hồ sơ người chơi: **hiện dòng mời đăng nhập** / hay ẩn hẳn phần thống kê + trận gần đây.
- **Q3** — Thư viện: **chỉ sửa không `--force`** / hay thử luôn `react-router-dom` 7 (đổi bản lớn, đề xuất để kế hoạch riêng).
- **Q4** — Báo cáo 64 (nhánh `test/kiem-thu-toan-he-thong`): **merge vào backup trước, rồi mới merge nhánh sửa này** (cả hai chỉ khi bạn duyệt kết quả) / hay giữ riêng chưa merge.
- **Q5** — Môi trường tạm của báo cáo 64 (:5095/:5195, DB `bd_full_walk`, `comp_full_walk`, `bd_full_test`, `comp_full_svc_test`, worktree `full-wt`): **giữ nguyên tới khi bạn bảo dọn** / hay dọn ngay khi bắt đầu đợt này.
- **Q6** — Có cập nhật `CLAUDE.md` không: **không cần** (không đổi kiến trúc, quy ước hay lệnh) / hay thêm một dòng về `courtLayoutState.js`.

## Thứ tự và tiêu chuẩn xong

1. M1 → Vitest xanh → đi thật quản lý + admin, laptop + 390 px.
2. M3 → Vitest xanh → đi thật khách vãng lai + khách đăng nhập.
3. M2 → `npm audit fix` ×3 → toàn bộ bộ tự động xanh như báo cáo 64 (2.423 ca + số ca mới) → so số audit.
4. Quét lại 180 lượt trang → viết báo cáo 65 kèm ảnh → **chờ bạn duyệt rồi mới merge** vào backup (`--no-ff`).

Xong khi: quản lý dùng được trang sơ đồ và lưu đúng chi nhánh; không còn hộp "rời trang" giả; khách vãng lai mở hồ sơ không còn 401; `npm audit --omit=dev` không còn mục **high** nào sửa được mà chưa sửa; mọi bộ test xanh.

# 48 — Kế hoạch giai đoạn A: dọn nền

> Ngày: 18/11/2026 · Nguồn: báo cáo review [47-review-pm-du-an.md](47-review-pm-du-an.md), mục 5–6.
> Trạng thái: **chờ duyệt ("code đi")**. Chưa sửa dòng code nào.
>
> Mục tiêu dự án đã chốt: **portfolio xin việc**.

---

## 0. An toàn: bản đang chạy trên Render

Render deploy từ nhánh `main` (`render.yaml` dòng 17: `branch: main`). Vì vậy:

| Thứ | Giá trị | Vai trò |
|---|---|---|
| Nhánh backup | `backup/main-truoc-giai-doan-a` @ `3b136ca` | Bản `main` hiện tại, đúng bản Render đang chạy |
| Tag backup | `backup-demo-2026-11-18` @ `3b136ca` | Mốc cố định, không ai vô tình commit lên được |
| Nhánh làm việc | `chore/giai-doan-a-don-nen` (tách từ `main`) | **Toàn bộ** giai đoạn A làm ở đây, xong hết mới merge vào `main` **một lần** |

- Trong lúc làm, `main` **không bị đụng** → Render vẫn chạy bản cũ.
- Nếu làm không kịp: cứ để nhánh làm việc đó, `main` vẫn nguyên.
- Nếu đã merge rồi mà muốn quay lại: đưa `main` về `backup-demo-2026-11-18` (chủ dự án quyết định và tự push).
- Backup hiện **chỉ có ở máy local**. Muốn có bản trên GitHub thì chủ dự án tự push: `git push origin backup/main-truoc-giai-doan-a backup-demo-2026-11-18`.

---

## 1. R1 — Sửa 4 test chập chờn trong `competitionGateway.test.js`

### Đo được
Chạy cả bộ backend 4 lần liên tiếp: 4 fail · 4 fail · 1 fail · 4 fail. Chạy riêng file đó: 41/41 pass.

### Nguyên nhân (đã đọc log lỗi)
1. Test "giới hạn tần suất mặc định" (dòng 324) gửi **330 request tuần tự**. Khi cả bộ chạy song song trên 8 lõi, test này vượt mức chờ mặc định **5 000 ms** của Jest → fail.
2. Jest đánh fail nhưng **vòng lặp vẫn chạy tiếp ngầm** và tiếp tục bắn `/leaderboards/rating` vào service giả dùng chung.
3. Các test SSE ngay sau đó đọc "request cuối cùng service giả nhận được", nên nhận nhầm request lạc kia:
   `Expected "/v1/tournaments/abc/stream?x=1"` — `Received "/v1/leaderboards/rating"`. Ba test SSE fail **dây chuyền** chỉ vì test đầu.

### Cách sửa
- Cho riêng test 330 request mức chờ rộng hơn (30 s), có ghi chú lý do.
- Các test SSE tìm request **theo đường dẫn mình gửi** thay vì lấy "request cuối", để một test lạc không kéo test khác fail theo.
- Không đổi code gateway, chỉ sửa test.

### Tiêu chí xong
Chạy cả bộ backend **5 lần liên tiếp đều 888/888**.

---

## 2. R2 — Thêm ESLint

Hiện **không package nào** có ESLint (backend, frontend, competition-service).

### Làm
- `backend/` và `frontend/`: ESLint 9 (flat config `eslint.config.js`), bộ luật `recommended`; frontend thêm `eslint-plugin-react-hooks` và `eslint-plugin-react-refresh` (mẫu chuẩn của Vite). Thêm script `npm run lint`.
- Chạy lần đầu, **sửa các lỗi thật** (biến không dùng, import thừa, sai luật hooks…).
- Thêm bước `npm run lint` vào hai job `backend-test` và `frontend-build` trong `.github/workflows/ci.yml`.
- **Không** thêm Prettier, **không** format lại toàn bộ code. Lý do: diff format hàng nghìn dòng sẽ che mất lịch sử `git blame`.

### Tiêu chí xong
`npm run lint` = 0 lỗi ở cả hai package; `npm test` vẫn xanh; `npm run build` frontend vẫn chạy.

---

## 3. I4 — Một nguồn tiến độ duy nhất

- `docs/02-progress/ProjectProgress.md`: sửa Phase 6 thành ✅ (CI, Docker, deploy Render, k6 đã xong) và thêm dòng chỉ sang `docs/05-extra/02-remediation/00-tien-do.md` là nguồn sự thật duy nhất.
- `00-tien-do.md`: thêm mục cho 47 (review) và 48 (giai đoạn A); ghi rõ **vì sao không có số 44** (cần chủ dự án cho biết — xem câu hỏi 4).
- Đưa báo cáo 47 vào nhánh này để đi cùng giai đoạn A.

---

## 4. I3 — Dọn nhánh (**chỉ làm khi chủ dự án đồng ý ở câu hỏi 1**)

- Xoá **69 nhánh local** đã merge hết vào `main`, dùng `git branch -d` (git tự từ chối nếu nhánh còn commit chưa merge, nên không mất code).
- **Không xoá**: `main`, nhánh backup, nhánh đang làm, `test/k6-availability-day` (kế hoạch 46), các nhánh còn commit chưa merge.
- **Không đụng** nhánh trên GitHub (`origin`). Xoá trên GitHub là việc của chủ dự án.
- Kèm danh sách đầy đủ các nhánh sẽ xoá trong báo cáo kết quả trước khi xoá.

---

## 5. Kết quả và merge

- Viết `48-ket-qua-giai-doan-a-don-nen.md` với bằng chứng: log 5 lần chạy test, output lint, output build.
- Chờ chủ dự án duyệt ("merge vào main đi") → merge **một lần** vào `main` local. Push lên GitHub (và Render tự deploy) là quyết định của chủ dự án.

---

## 6. Ngoài phạm vi giai đoạn A

- Kế hoạch 46 (k6 lưới ngày) — **giữ nguyên**, chờ quyết định ở câu hỏi 2.
- Đăng nhập nhiều thiết bị, nhắc lịch, bỏ `alert()`, Sentry… thuộc giai đoạn B, C.
- Không đổi hành vi app, không đổi dữ liệu, không chạy migration.

---

## 7. Câu hỏi cần chủ dự án trả lời

> Câu nào chưa trả lời thì **không làm** phần đó.

1. **Xoá 69 nhánh local đã merge** (mục 4) — đồng ý không? Có xoá luôn nhánh rỗng `docs/review-pm-du-an` không? Nhánh đó tôi tạo lúc viết báo cáo 47, nay không cần vì báo cáo đã chuyển sang nhánh giai đoạn A.
2. **Kế hoạch 46** (`test/k6-availability-day`, dừng ở "đo xong một nửa"): đo nốt rồi merge, hay dừng hẳn? Trong giai đoạn A tôi chưa đụng.
3. **ESLint cho `services/competition-service`**: gộp luôn vào giai đoạn A, hay để sau? Mặc định trong kế hoạch: **chỉ backend + frontend**.
4. **Số 44**: có kế hoạch 44 bị bỏ không, hay chỉ là đánh số nhảy? Tôi cần câu trả lời để ghi vào `00-tien-do.md`.

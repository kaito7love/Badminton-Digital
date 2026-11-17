# 48 — Kết quả giai đoạn A: dọn nền

> Ngày: 18/11/2026 · Nhánh: `chore/giai-doan-a-don-nen` (tách từ `main` @ `3b136ca`) · Kế hoạch: [48-ke-hoach-giai-doan-a-don-nen.md](48-ke-hoach-giai-doan-a-don-nen.md)
> Trạng thái: **chờ duyệt merge** ("merge vào main đi"). Chưa push.

## An toàn
`main` không bị đụng. Bản đang chạy trên Render nằm ở nhánh `backup/main-truoc-giai-doan-a` và tag `backup-demo-2026-11-18` (cùng `3b136ca`, chỉ ở máy local).

## R1 — test chập chờn: XONG
| | Trước | Sau |
|---|---|---|
| Cả bộ backend, nhiều lần liên tiếp | 4 fail · 4 fail · 1 fail · 4 fail | **888/888 trong 8 lần liên tiếp** (5 lần + 3 lần chạy cuối) |

Nguyên nhân và cách sửa: xem mục 1 của kế hoạch. Chỉ sửa `backend/tests/competitionGateway.test.js` (timeout riêng 30 s cho test 330 request; test SSE tìm request theo đường dẫn qua `seenAll`/`seenStream`). Không đổi code gateway.

## R2 — ESLint: XONG (backend, frontend)
| | Lỗi | Cảnh báo |
|---|---:|---:|
| Backend `npm run lint` | **0** (trước khi sửa: 30) | 0 |
| Frontend `npm run lint` | **0** (trước khi sửa: 5 thật) | 21 |

- Cấu hình: `backend/eslint.config.js`, `frontend/eslint.config.js` (ESLint 9, luật `recommended`; frontend thêm `react-hooks/rules-of-hooks`, `exhaustive-deps` ở mức cảnh báo, `react/jsx-uses-vars`). Không Prettier, không format lại code.
- Sửa lỗi thật, chỉ xoá/đổi tên thứ không dùng: import `Employee`, `sequelize`, `errorResponse`, `addSessionExtraRules`, `EmptyState`, `formatMoney`, `nextIds`, state `meta` thừa ở `HistoryPage`; tham số `next` của `errorHandler` đổi thành `_next` (Express vẫn đếm đủ 4 tham số). Migration/seeder được miễn kiểm tham số theo chữ ký chuẩn của sequelize-cli.
- **21 cảnh báo `exhaustive-deps` giữ nguyên làm cảnh báo**: sửa chúng là đổi thời điểm gọi API ở nhiều trang, ngoài phạm vi "dọn nền". Đề nghị xử lý từng trang ở giai đoạn sau.
- CI (`.github/workflows/ci.yml`): thêm `npm run lint` vào job `backend-test` và `frontend-build`. **Chưa kiểm được trên GitHub Actions** (chưa push).

## I4 — tài liệu tiến độ: XONG
`ProjectProgress.md` Phase 6 → DONE kèm link sang `00-tien-do.md`; `00-tien-do.md` thêm mục 32.

## Kiểm chứng cuối (chạy thật trên nhánh)
- Backend: `npx jest` 888/888 (×3 lần cuối), `npx eslint .` sạch.
- Frontend: `vitest run` 547/547, `npx eslint .` 0 lỗi, `npm run build` thành công.
- Không chạy: `npm run test:security` (cần DB test), test của `competition-service` (cần MySQL), GitHub Actions.

## Chưa làm (chờ chủ dự án)
1. I3 — xoá 69 nhánh local đã merge (và nhánh rỗng `docs/review-pm-du-an`).
2. Kế hoạch 46 (`test/k6-availability-day`).
3. ESLint cho `services/competition-service`.
4. Lý do không có kế hoạch số 44 (chưa ghi vào `00-tien-do.md`).

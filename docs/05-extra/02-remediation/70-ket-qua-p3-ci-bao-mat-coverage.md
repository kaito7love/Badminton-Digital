# Kết quả 70 · P3 — CI chạy tầng bảo mật và đo coverage

Nhánh: `fix/ke-hoach-70-p3-ci-bao-mat-coverage`, cắt từ backup @ `d551087`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Đã làm
| File | Thay đổi |
|---|---|
| `.github/workflows/ci.yml` | **Job mới `backend-security`**: MySQL 8.4 → sinh hai JWT secret ngẫu nhiên → `npm ci` → migrate → seed → `npm run test:security -- --coverage`. `backend-test` và `frontend-build` nay chạy test kèm `--coverage`. Mỗi job in bảng coverage vào trang tóm tắt (cả khi test đỏ). Workflow có 5 job thay vì 4 |
| `.github/scripts/coverage-summary.js` | Script Node thuần, không cần gói nào: đọc `coverage-summary.json` rồi ghi bảng ra `GITHUB_STEP_SUMMARY`. Không chặn merge; nếu thiếu file thì chỉ ghi chú |
| `backend/package.json` (khối `jest`), `backend/tests-security/jest.config.js` | Coverage tính trên **mọi** file `src/**/*.js` (trừ migrations, seeders, docs), kể cả file chưa test nào chạm tới, để con số không bị đẹp giả |
| `frontend/vite.config.js`, `frontend/package.json` + lock | Thêm gói dev `@vitest/coverage-v8` **2.1.9**, ghim đúng phiên bản vì phải trùng với vitest 2.1.9; tính trên mọi file `src/**/*.{js,jsx}` |
| `.gitignore`, `backend/eslint.config.js` | Bỏ qua `coverage/` và `coverage-security/` |
| `README.md` | Mục CI ghi 5 job và bảng coverage có số thật, kèm giải thích vì sao coverage frontend thấp |

Không đổi code ứng dụng. Gói mới chỉ là gói dev: `npm audit --omit=dev` mức cao vẫn 0.

## 2. Kiểm thử
GitHub Actions chưa chạy được vì chưa push. Tôi chạy lại **đúng từng lệnh** của 3 job đã sửa trên máy, trong worktree sạch (không có `backend/.env`), bằng `env -i`: chỉ có các biến DB_* và JWT giống job CI, DB mới `bd_p3_ci2_test` tạo từ đầu.

| Job · bước | Kết quả |
|---|---|
| backend-test · lint | 0 lỗi |
| backend-test · `npm test -- --coverage` | 1079/1079, 37 giây |
| backend-security · migrate + seed trên DB trống | OK |
| backend-security · `test:security -- --coverage` | **268/268**, 118 giây |
| frontend-build · lint | 0 lỗi (21 cảnh báo `exhaustive-deps` cũ, cố ý giữ từ giai đoạn A) |
| frontend-build · `npm test -- --run --coverage` | 55 file, 696/696 |
| frontend-build · build | OK |
| `npm ci` từ lockfile mới | OK, vitest 2.1.9 và coverage-v8 2.1.9 |
| `ci.yml` đọc lại bằng js-yaml | Hợp lệ, 5 job; test ghim SHA cho Actions và test `permissions:` (`groupDRules.test.js`) vẫn xanh |

**Số coverage đo được:**
| Bộ | Dòng | Câu lệnh | Hàm | Nhánh |
|---|---:|---:|---:|---:|
| Backend · unit | 48,46% (3214/6631) | 48,64% | 46,17% | 42,37% |
| Backend · tầng bảo mật | 59,37% (3925/6611) | 58,17% | 55,8% | 41,63% |
| Frontend · Vitest | 28,62% (6460/22567) | 28,62% | 49,63% | 85,38% |

Ghi chú trung thực:
- Hai bản đo backend lệch nhau đúng một file (`utils/demoSeedGuard.js`, khoảng 20 dòng): bản đo tầng bảo mật không tính file này. Không ảnh hưởng đáng kể tới con số.
- Trên Windows, `npm run` trong `env -i` thiếu `COMSPEC` nên thoát mã 1 mà không in gì. Đây là lỗi của cách giả lập trên máy tôi, không phải của CI: runner Linux không cần biến này, và khi thêm biến vào thì chạy đúng.
- Lần chạy thật đầu tiên trên GitHub sẽ là bằng chứng cuối cùng. Nó chỉ xảy ra khi bạn push (P0).

## 3. Ảnh hưởng
- Mỗi lần push sẽ thêm khoảng 3–4 phút cho job `backend-security`. Job này chạy song song với các job khác nên tổng thời gian chờ gần như không đổi.
- Không có migration, không thay đổi gì ở bản live.

## 4. Còn chờ bạn
- Chưa cập nhật `CLAUDE.md` và `00-tien-do.md`.
- Server tạm :5098, các DB thử `bd_p1_test`, `bd_p3_ci_test`, `bd_p3_ci2_test` và worktree `scratchpad/p3-wt` vẫn giữ nguyên.

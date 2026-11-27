# Kết quả 72: README cho người tuyển dụng (P4 của kế hoạch 70)

Nhánh `docs/ke-hoach-72-readme-tuyen-dung`, cắt từ backup @ `3880d84`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

Bạn duyệt kế hoạch 72 theo đề xuất:
- Q1 (b): thêm `README.en.md` cho phần đầu.
- Q2: giữ các màn hình đã đề xuất.
- Q3: commit script chụp ảnh.
- Q4 và Q5: kế hoạch không ghi đề xuất riêng. Tôi làm theo phần R2 và R4 bạn đã duyệt: chụp từ backup, in mật khẩu demo trừ admin.

Không đụng `src/`, giao diện hay API.

## 1. Đã làm

| # | Việc | Ở đâu |
|---|---|---|
| R1 | Khối **Xem nhanh** ngay dưới tiêu đề: giới thiệu, link demo, cảnh báo khởi động nguội, **GIF luồng đặt sân** | `README.md` |
| R2 | Lưới **6 ảnh**, mỗi ảnh có chú thích và `alt` mô tả nội dung: đặt sân, sơ đồ mặt bằng, quầy, báo cáo, thi đấu, điện thoại | `docs/readme/` |
| R3 | Mục **Điểm nhấn kỹ thuật**, 6 mảng. Mỗi mảng link tới báo cáo chứng minh có trong backup | `README.md` |
| R4 | Bảng **Tài khoản demo**, giống khối trên trang đăng nhập (`LoginPage.jsx`); admin ghi "không công khai" | `README.md` |
| R5 | Đo lại con số (§3) | `README.md` |
| R6 | Sắp lại: Xem nhanh → Ảnh → Điểm nhấn → Tài khoản → Mục lục → phần cũ. Đoạn giới thiệu cũ chuyển vào Xem nhanh, không mất nội dung | `README.md` |
| Q1 | `README.en.md`: Xem nhanh, ảnh, điểm nhấn, stack, tài khoản demo. Phần còn lại link về bản tiếng Việt. Link qua lại giữa hai bản ở dòng đầu | `README.en.md` |
| Q3 | Hai script chụp lại và hướng dẫn, thêm `gifenc` và `pngjs` vào devDependencies của `e2e/` | `e2e/scripts/`, `e2e/README.md#ảnh-readme` |

**Khác kế hoạch một chút:**
- Kế hoạch R2 có 4 ảnh laptop và 1 ảnh điện thoại. Ảnh "đặt sân và sơ đồ" ghép chung thì cao gần 1 500 px, và thanh tóm tắt (cố định ở đáy màn hình) đè lên sơ đồ. Tôi tách thành hai ảnh, nên lưới thành 3 hàng × 2, đều nhau.
- Ảnh quầy không chụp hộp "Thanh toán & đóng sân" mở sẵn. Hộp đó làm mờ cả trang, và lúc chụp là nửa đêm nên tiền sân chỉ có 2.000đ cho 2 phút chơi. Ảnh chụp chính màn hình sân: giờ chạy, đồ đã gọi, nút đóng sân và tính tiền.

## 2. Cách làm ảnh
- Server giống bản Render chạy cục bộ: backend phục vụ bản build frontend (`VITE_SHOW_DEMO_ACCOUNTS=true`), `DEMO_MODE=true`, dịch vụ thi đấu chạy kèm.
- Hai DB mới: DB app chính seed bằng seeder demo, DB thi đấu seed bằng `seed:demo`.
- Seed không có lịch đặt hay sân đang chơi. `e2e/scripts/readme-demo-data.js` tạo thêm 9 lịch đặt cho ngày mai và ngày kia, cùng 2 sân đang chơi có đồ gọi thêm. Tất cả **qua API bằng tài khoản nhân viên demo**, như quầy vẫn làm, không ghi thẳng DB. Chú thích dưới lưới ảnh ghi rõ điều này.
- `e2e/scripts/readme-shots.js` chụp bằng Playwright (Chrome đã cài, chế độ tối):
  - Laptop 1440 px, điện thoại 390 px (tỉ lệ 2).
  - GIF 960×600: khung nhìn 1200×750 ở tỉ lệ 0,8, vẫn là bố cục laptop. Mã hoá bằng `gifenc`; máy không có ffmpeg.
- Trang đặt sân luôn dùng **ngày mai**, nên chụp giờ nào cũng có lưới đầy đủ. Lần chụp này chạy sau 0h.
- **Bản cuối chụp lại từ đầu** trên một DB app chính mới (`bd_k72b_demo_test`), theo đúng các bước ghi trong `e2e/README.md`, để chắc script chạy lại được.

## 3. Con số đo lại (28/11/2026, trên nhánh)

| Mục | README cũ | Mới | Lệnh |
|---|---|---|---|
| Test unit backend | 1 079 | **1 118** (coverage dòng 48,8%) | `npx jest --coverage` |
| Test tầng bảo mật | 268 | **319** (61,7%) | `test:security` trên `bd_e71d_sec_test` |
| Test Vitest | 696 | **731** (30,5%) | `vitest run --coverage` |
| Operation API app chính | 118 | **136** | `npm run docs:build`: "khớp 1-1 với 136 route" |
| Operation dịch vụ thi đấu | 121 | **124** | đếm theo method trong `openapi/competition-service.v1.yaml` |
| Request Postman | 131 / 25 nhóm | **149 / 28 nhóm** | đếm trong collection |

Ghi chú:
- **Tầng bảo mật** lần này chạy với `.env` của máy, có bật cấu hình thi đấu. Vì vậy cuối lần chạy có cảnh báo "Cannot log after tests are done" từ dispatcher. Trên CI không có biến `COMPETITION_*` nên không gặp. Cả 16 bộ đều đạt.
- **Vitest:** `node_modules` ở E:\ thiếu `@vitest/coverage-v8` (lockfile có, máy chưa `npm ci` lại sau P3), và bản cài ở worktree p3 hỏng gói `vite`. Tôi `npm ci` riêng trong worktree của nhánh này, **không đụng E:\\**.

## 4. Kiểm

| Kiểm | Kết quả |
|---|---|
| Link tương đối, ảnh và anchor `#…` trong `README.md`, `README.en.md`, `e2e/README.md` | **127 link, 0 hỏng**. Script kiểm được thử ngược trước: bắt đúng link hỏng và anchor sai |
| README đã render (markdown-it, cho HTML như GitHub, CSS `github-markdown-css`) ở 1280 px và 390 px | Không tràn ngang. Lưới ảnh 2 cột ở cả hai cỡ. Trên điện thoại, bảng tài khoản cuộn ngang trong bảng, như GitHub |
| Dung lượng (giới hạn kế hoạch: GIF ≤ 3 MB, tổng ≤ 5,5 MB) | Xem §5 |
| Từng khung GIF | Soát cả 8 khung: chọn ngày → chọn 18:00 → hộp xác nhận → trang đăng nhập → điền → quay lại, lựa chọn giữ nguyên → Lịch đặt sân |
| File bị đổi | Chỉ `README.md`, `README.en.md`, `docs/readme/`, `e2e/` (2 script, README, `package.json` và lock) và hai file báo cáo 72 |

Chưa kiểm được: cách GitHub render thật, vì nhánh chưa push. Bộ lọc HTML của GitHub giữ `<table>`, `<img width>`, `align` và `valign`, nên dự kiến giống bản xem cục bộ.

## 5. Ảnh

Chụp lần cuối lúc 00:19 ngày 28/11/2026, trên DB mới `bd_k72b_demo_test`:
- `readme-demo-data.js`: 9/9 lịch đặt, 2 sân mở.
- `readme-shots.js`: 7/7 ảnh, khoảng 31 giây.

| File | Cỡ ảnh | Dung lượng |
|---|---|---:|
| `dat-san.gif` (8 khung, khoảng 14 giây) | 960×600 | 342 KB |
| `dat-san.jpg` | 1440×770 | 87 KB |
| `so-do.jpg` | 1440×714 | 66 KB |
| `quay-san.jpg` | 1440×1000 | 119 KB |
| `bao-cao.jpg` | 1440×1150 | 98 KB |
| `thi-dau.jpg` | 1440×900 | 81 KB |
| `dien-thoai.jpg` | 780×1688 | 128 KB |
| **Tổng** | | **≈ 921 KB** (giới hạn 5,5 MB; GIF ≤ 3 MB) |

## 6. Phát hiện ngoài phạm vi (chưa sửa)
- **Thanh tab trên điện thoại** có nhãn "Profile" bằng tiếng Anh, giữa các nhãn tiếng Việt. Thấy rõ trong `dien-thoai.jpg`.
- `docs/APIDesign.md` vẫn ghi "118 operation". Kế hoạch chỉ cho sửa README.
- `npm audit` của `e2e/` báo lỗ hổng mức cao ở `@playwright/test` 1.49.1 (tải trình duyệt không kiểm chứng chỉ). Lỗ hổng có từ P2, không do nhánh này. Sửa cần lên 1.55.1 trở lên.
- Báo cáo 69 (kiểm thử trước khi lên host) vẫn nằm trên nhánh `test/kiem-thu-truoc-khi-len-host`, nên mục Điểm nhấn chưa link tới.

## 7. Còn chờ bạn
- Duyệt rồi merge vào backup.
- Ảnh chụp từ backup. Bản live (`main`) chưa có vài thứ, ví dụ tab "Đơn online", cho tới khi làm P0.
- Môi trường kiểm vẫn chạy:
  - Backend :5186 và :5187, dịch vụ thi đấu :5106, trang xem README :5199.
  - DB `bd_k72_demo_test`, `bd_k72b_demo_test`, `bd_k72_comp_test`.

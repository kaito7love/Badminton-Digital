# Kết quả kế hoạch 75: làm mới trang portfolio theo `main` mới

Kế hoạch: [75-ke-hoach-portfolio.md](75-ke-hoach-portfolio.md). Bạn duyệt theo đề xuất cả 6 câu (30/11/2026).

## Kết luận

Đã sửa hai file trong thư mục portfolio `E:\Profile\portfolio-site\portfolio-site`, đều **chưa commit, chưa deploy**:
- `badminton.html`: 125 dòng thay đổi theo `git diff --stat`, 1,04 MB → 1,13 MB;
- `index.html`: thẻ dự án, cả VI và EN.

Mọi con số trên hai trang đến từ lần đo ngày 30/11/2026 trên `main` `6822c7c`, cũng chính là bản demo đang chạy.

Việc còn lại của bạn:
- mở hai file trên máy để xem;
- commit và deploy Vercel;
- sửa CV ở bản `.docx` theo §4;
- tự quyết có làm lại `og.png` không (§5).

## 1. Số đo ngày 30/11/2026 (`main` `6822c7c`, cài thư viện sạch, DB thử mới)

| Bộ | Kết quả | Ghi chú |
|---|---|---|
| Jest backend | 1.118 / 1.118 (76 file) | Chạy song song, không lỗi |
| Tầng bảo mật | 319 / 319 (16 file) | Coverage dòng 61,7%, hàm 57,9%, nhánh 43,95% |
| Vitest | 731 / 731 (59 file) | Coverage dòng 30,5%, hàm 50,3%, nhánh 84,7% |
| Service thi đấu, lượt 1 | 446 / 447 | Xem dưới |
| Service thi đấu, lượt 2 (máy rảnh) | **447 / 447**, 21 phút 18 giây | Số này được dùng trên trang |
| E2E Playwright | 12 / 12 (6 luồng × laptop, điện thoại), 2 phút | Chạy trên server giống bản Render |
| Operation | 136 (`docs:build`, khớp 1-1 route) + 124 (spec service) = **260** | |
| Bảng (không tính SequelizeMeta) | 36 + 22 = **58** | Đếm trên DB vừa migrate |
| Migration DB chính | 49 | |
| Postman | 149 request, 28 nhóm | |

**Lượt 1 của service: 1 test hỏng** (`liveScoring › bấm 3 game (2–1)`). Lỗi giống hệt báo cáo 69b:
- Lượt đó chạy cùng lúc với tầng bảo mật, E2E và lần seed DB thi đấu, nên MySQL quá tải và riêng file này chạy 430 giây.
- Luồng SSE của test dùng token 60 giây, hết hạn trước khi đủ sự kiện.

Tôi chạy lại **cả bộ** khi máy không làm gì khác: 447/447. Code service không đổi.

## 2. `badminton.html`: trước và sau

| Khối | Trước (bản 26/11 trên máy) | Sau |
|---|---|---|
| Ô số đầu trang | 2.003 test · 239 operation · 55 bảng | **2.615** · **260** (136 + 124) · **58** (36 + 22). Ô "0 lỗi qua 180.000 request" giữ |
| Vận hành (5 ảnh) | Chụp 11/10/2026 | Chụp lại 30/11/2026: sân đang chơi có đồ gọi kèm, giỏ bán lẻ 3 món, báo cáo, cửa hàng, dashboard |
| MỚI | "Từ giữa tháng 10": đặt sân, thông báo, bảo mật | "Tháng 10 – 11/2026", kèm **ảnh mới lưới `/dat-san`**. 7 mục: luật đặt sân, phiên theo thiết bị, VNPay sandbox (chỉ IPN ghi nhận đã trả), lệ phí và giữ chỗ 15 phút, vận hành (thông báo, nhắc lịch email, Cài đặt, `/audit`), bảo mật (thêm giới hạn theo tài khoản, ghim JWT), tự tìm lỗi (11 + 3 + 4 lỗi, đã sửa) |
| Thi đấu (3 ảnh) | 121 operation; bảng chiếu là giải đã kết thúc | 124 operation, thêm câu về giữ chỗ 15 phút. Bảng chiếu là **buổi giao lưu đang đánh**, có tỉ số trực tiếp |
| Triển khai | Reset đêm "27 phút 8 giây" | "24–28 phút" (5 đêm 25–29/11, đọc từ GitHub Actions). Thêm 3 mục: log + Sentry, sao lưu/khôi phục, giả lập Rollback trước khi push 107 commit |
| Kiểm thử | 4 bộ, số 26/11 | 5 bộ, thêm hàng **Playwright 12**. Ghi chú: ngày đo, coverage, thời gian service, CI chạy cả năm bộ, E2E chỉ cảnh báo. Thêm dòng k6 lưới ngày (p95 94–146 ms, báo cáo 46) |
| OpenAPI | 118 / 121 | 136 / 124 |
| Chưa làm | 4 mục, **3 mục đã xong** trên `main` mới | Viết lại 5 mục: hoàn tiền qua cổng và VNPay tắt trên demo, chỉ một tiến trình, sao lưu chưa định kỳ, demo ngủ + **Aiven 21/12/2026**, E2E chỉ cảnh báo / chưa thử Safari, Firefox, điện thoại thật |
| Công nghệ | 22 mục | Thêm Playwright, pino, Sentry, VNPay (sandbox) |
| Bản EN | Như trên | Dịch song song mọi chỗ, cùng số |

**Không đổi:**
- bố cục, CSS, màu và font;
- tiếng Việt mặc định, nút VI/EN;
- khối Kiến trúc, "2 lỗi", Bảo mật, k6 cũ;
- mọi liên kết (danh sách `href` trước/sau giống hệt).

**Ảnh:**
- 9 ảnh 1500×938 JPEG, 65–106 KB mỗi ảnh, nhúng một lần dạng `background-image` dùng chung cho hai ngôn ngữ.
- Chụp bằng Playwright với Chrome cài sẵn trên backend tạm chạy `main` + DB seed mới + `readme-demo-data.js`, có dịch vụ thi đấu với `seed:demo`.

## 3. `index.html`: thẻ Badminton Digital (VI và EN)

| | Trước | Sau |
|---|---|---|
| Endpoint | 235 (114 + 121) | 260 (136 + 124) |
| Bảng | 53 (32 + 21) | 58 (36 + 22) |
| Test | 1.328 (549 / 356 / 423) | 2.615 (1.118 backend, 319 bảo mật, 731 giao diện, 447 service) |
| Gạch đầu dòng | 42 migration, JWT tự gia hạn; 324 assertion Postman quét 112 endpoint, OpenAPI 114; thi đấu 121 operation | 49 migration, phiên theo thiết bị, VNPay chỉ IPN; E2E + tầng bảo mật trong CI, Postman 149 request sinh OpenAPI 136; thi đấu thu lệ phí giữ chỗ 15 phút, 124 operation |
| Chip | | Thêm Playwright |

Câu "324 assertion quét 112 endpoint" đã bỏ, vì hôm nay không chạy lại Newman. Thay bằng số đếm được từ chính collection.

## 4. CV cần sửa ở bản `.docx` (tôi không sửa PDF)

Mục **Badminton Digital Management**, giống nhau ở bản VI (`Nguyen_Phan_Hoai_Nam_CV_VI.pdf`) và EN:

| Chỗ | Đang ghi | Nên ghi |
|---|---|---|
| Thời gian | 05/2026 – 10/2026 | 05/2026 – 11/2026 |
| Gạch 1 | 114 REST endpoint, 42 migration; dịch vụ thi đấu 121 endpoint; 53 bảng | 136 endpoint, 49 migration; 124 endpoint; 58 bảng |
| Gạch 2 | "JWT access/refresh token tự động gia hạn" | Có thể thêm "mỗi thiết bị một phiên, refresh token xoay vòng" |
| Gạch 4 | 1.328 test (549 / 356 / 423); Postman 127 request, 249 test; CI chạy test backend + build frontend | 2.615 test (1.118 Jest, 319 bảo mật trên MySQL thật, 731 Vitest, 447 service) + E2E Playwright 6 luồng; Postman 149 request; CI 6 job (thêm tầng bảo mật có coverage và E2E) |
| Gạch 5 | OpenAPI 3 (114 operation) | 136 operation |
| Gợi ý thêm | — | VNPay sandbox (IPN có ký), sao lưu/khôi phục, log JSON + Sentry |

Phần kỹ năng "Kiểm thử" có thể thêm Playwright.

## 5. Ngoài phạm vi, chỉ báo

- **`og.png`** (ảnh xem trước khi chia sẻ link) vẫn in "1.328 test tự động". Thẻ `og:image:alt` trong `index.html` mô tả đúng ảnh đó nên tôi giữ nguyên. Muốn đổi thì phải làm lại ảnh 1200×630 rồi sửa cả alt.
  - Lưu ý: "132 REST endpoint" trên ảnh là số của Paw Premier House.
- **Artifact cũ** trên claude.ai: không cập nhật (Q5).
- **Môi trường thử còn chạy** (tôi để chạy tới khi bạn bảo tắt):
  - :5193 (backend `main`, chế độ demo) + :5109 (service) + DB `bd_k75_shot_test`, `bd_k75_comp_test` (dùng để chụp lại ảnh nếu cần);
  - :5192 (server E2E, DB `bd_k75_e2e_test`);
  - :5198 (máy chủ tĩnh xem trước trang);
  - DB `bd_k75_sec_test`, `bd_k75_svc_test`.

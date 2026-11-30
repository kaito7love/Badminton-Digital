# Kế hoạch 75: làm mới trang portfolio theo `main` mới (P6 của kế hoạch 70)

Nhánh `docs/ke-hoach-75-portfolio`, cắt từ `main` @ `6822c7c`.
Trạng thái: **đã duyệt theo đề xuất cả 6 câu (30/11/2026).**

## 1. Hiện trạng (đo ngày 30/11/2026)

| Bản | Mô tả | Lệch so với `main` mới |
|---|---|---|
| **Đang chạy trên Vercel** (`namnguyen-dev.vercel.app/badminton.html`, repo portfolio commit `025205b`) | Bản 11/10/2026: 1.328 test, 235 operation, "05.2026 — 10.2026" | Thiếu toàn bộ việc từ giữa tháng 10 |
| **File trên máy, chưa commit** (`E:\Profile\portfolio-site\portfolio-site\badminton.html`, +46/−22 dòng) | Bản 26/11 tôi sửa, mô tả `main` cũ `3b136ca`: 2.003 test, 239 operation, 55 bảng | Thiếu giai đoạn A–D và kế hoạch 44–74, vì lúc đó chúng chưa lên `main` |
| **Thẻ dự án ở `index.html`** (cả VI và EN, cùng `<meta description>`) | 235 endpoint, 1.328 test | Lệch cả hai bản trên |

Vì sao bây giờ: P0 (kế hoạch 74) đã đưa mọi thứ lên `main` và bản live. Quy tắc cũ "số liệu phải mô tả `main`" giờ cho phép kể hết.

### Số liệu trên `main` mới, đo sẵn để lập kế hoạch

Khi làm sẽ **đo lại đúng ngày sửa**, theo quy tắc "mọi con số đến từ một lần chạy trong ngày".

| | Bản trên máy (26/11, `main` cũ) | `main` mới `6822c7c` |
|---|---|---|
| Jest backend | 888 | 1.118 |
| Tầng bảo mật (MySQL thật) | 143 | 319 |
| Vitest | 547 | 731 |
| Service thi đấu | 425 | 447 |
| **Tổng** | **2.003** | **2.615** |
| E2E Playwright | — | 6 luồng, laptop và điện thoại |
| Operation | 118 + 121 = 239 | 136 + 124 = **260** |
| Bảng CSDL (không tính SequelizeMeta) | 34 + 21 = 55 | 36 + 22 = **58** |
| CI | 4 job | 6 job: thêm tầng bảo mật (có coverage) và E2E (chỉ cảnh báo) |

Nguồn của các số:
- **Test:** báo cáo 69b và kế hoạch 74 §2. Code không đổi từ đó.
- **Operation:** `docs:build` của app chính, và đếm trên `openapi/competition-service.v1.yaml` của service.
- **Bảng:** đếm trên DB giả lập của kế hoạch 74.

## 2. Việc sẽ làm

### 2.1 `badminton.html`: sửa theo từng khối của trang

| Khối hiện có | Sửa |
|---|---|
| Dòng thời gian, hero | "05.2026 — 11.2026" giữ. Ba ô số: 2.615 test, 260 operation, 58 bảng. Ô "0 lỗi qua 180.000 request" giữ, có ghi ngày đo |
| **Vận hành** (5 ảnh, chụp 11/10) | Chụp lại cả 5 trên dữ liệu seed mới, ghi ngày chụp. Đổi ảnh "Tổng quan" sang màn có dữ liệu thật hơn nếu cần (Q2) |
| **MỚI** (hiện là "từ giữa tháng 10: đặt sân, thông báo, bảo mật") | Viết lại thành **"Từ tháng 10 tới cuối tháng 11"**, gom theo nhóm, mỗi nhóm 1–2 câu và một con số đo được. Danh sách ở dưới bảng này |
| **Thi đấu** (3 ảnh) | Chụp lại. Thêm một câu về lệ phí và giữ chỗ 15 phút (giai đoạn D) |
| **Kiến trúc**, **2 lỗi tìm được**, **Bảo mật** | Giữ. Bổ sung ở Bảo mật: giới hạn đăng nhập sai theo tài khoản, ghim HS256, phiên theo thiết bị |
| **Triển khai** ("chi phí 0 đồng, Render + Aiven") | Câu chữ tuỳ Q4 (Aiven ngừng gói miễn phí ngày 21/12). Thêm sao lưu/khôi phục có manifest, log JSON + `requestId`, Sentry chỉ bật khi cấu hình. Thêm một dòng về cách đưa lên `main`: giả lập Rollback trước khi push |
| **Kiểm thử** | Bảng 4 bộ theo số mới. Thêm hàng E2E. Thêm dòng coverage (lấy từ README, ngày 28/11 hoặc đo lại). Giữ đoạn k6, bổ sung lưới ngày `/dat-san` p95 94–146 ms (báo cáo 46) |
| **OpenAPI** | 118 → 136 operation, service 121 → 124 |
| **Chưa làm** | Viết lại (§2.2) |
| **Công nghệ** | Thêm Playwright, pino, Sentry, VNPay (sandbox). Giữ đúng phiên bản: React 18, Vite 5, Tailwind 3, Express 4, Sequelize 6 |
| **Bản tiếng Anh** | Dịch song song mọi chỗ trên, cùng số |

**Nội dung khối "MỚI"** (nguồn là báo cáo của từng kế hoạch):
- **Phiên đăng nhập theo thiết bị:** mỗi thiết bị một phiên, xoay refresh token có ân hạn 30 giây, xem và thu hồi từng thiết bị (52, 56).
- **Thanh toán VNPay sandbox:** HMAC-SHA512; IPN là nơi duy nhất ghi nhận đã trả; cổng tắt thì giao diện khoá nút chứ không lỗi cụt (58, 63).
- **Thi đấu thu lệ phí:** giữ chỗ 15 phút, đôn người chờ khi hết hạn (60, 61).
- **Vận hành:**
  - nhắc lịch qua email (51);
  - màn hình Cài đặt chính sách, kiểm chéo khung giờ ở server (62);
  - nhật ký kiểm toán `/audit` (53).
- **Kiểm thử và siết lại:**
  - đợt kiểm toàn hệ thống: 2.423 test và 3 phát hiện, đã sửa (64, 65);
  - bỏ màn hình trắng khi chuyển trang (66);
  - siết bảo mật (68);
  - E2E tìm ra 6 lỗi E1–E6, đã sửa (70, 71).

### 2.2 Khối "Chưa làm" viết lại cho đúng `main` mới

**Bỏ**, vì đã xong:
- "một người chỉ giữ một refresh token";
- "lệ phí chỉ hiển thị";
- "chưa có sao lưu, chưa gom log".

**Thay bằng những gì thật sự còn dở:**
- **Tiền:** hoàn tiền qua cổng thanh toán chưa làm; huỷ hoá đơn vẫn hoàn tiền ngoài hệ thống. Bản demo không bật VNPay nên khách chỉ thấy "Chưa khả dụng".
- **Vận hành:** backend phải chạy đúng một tiến trình, vì giới hạn tần suất, SSE và job 5 phút đều nằm trong bộ nhớ. Sao lưu có script nhưng bản demo chưa chạy định kỳ.
- **Demo:**
  - gói miễn phí ngủ sau 15 phút, mở lại mất khoảng 30 giây (kế hoạch 73, P5);
  - DB của demo phụ thuộc quyết định Aiven (Q4).
- **Kiểm thử:** E2E mới chỉ cảnh báo trên CI. Chưa thử trên Safari, Firefox và điện thoại thật.

### 2.3 `index.html`: thẻ dự án

Cập nhật ở cả VI và EN:
- số endpoint và số test;
- các dòng mô tả ngắn;
- `<meta name="description">` ở đầu trang (đang ghi "132 REST endpoint, 1.328 test": tổng của cả portfolio, sẽ tính lại).

### 2.4 Ngoài `badminton.html` và `index.html`
- **CV PDF** (`Nguyen_Phan_Hoai_Nam_CV_VI.pdf`, `..._EN.pdf`): tôi không sửa được PDF cho ra đẹp. Nếu CV có số cũ, tôi liệt kê từng chỗ để bạn sửa ở bản `.docx` (Q1).
- **Artifact cũ** (claude.ai): Q5.

## 3. Cách làm
1. **Đo lại trên `main`** trong một worktree riêng, với DB thử mới:
   - Jest chạy tuần tự, tầng bảo mật, Vitest, service, E2E;
   - đếm operation và bảng.
2. **Chụp lại ảnh** trên một backend tạm chạy `main`, DB seed mới.
   - Dùng lại `e2e/scripts/readme-demo-data.js` để có lịch đặt và sân đang chơi.
   - Ảnh 1500 px JPEG, nhúng kiểu `background-image` dùng chung cho hai ngôn ngữ, như cách đã chốt.
3. **Sửa `badminton.html` và `index.html`** trực tiếp trong thư mục portfolio, **không commit, không deploy**. Repo portfolio do bạn quản lý.
4. **Kiểm:**
   - mở file trong trình duyệt ở 1440 px và 390 px, cả VI/EN, cả tối/sáng;
   - không cuộn ngang, không lỗi JS, mọi liên kết sống (chạy trình kiểm liên kết của kế hoạch 72);
   - dung lượng file không phình (hiện 1,07 MB);
   - so từng con số trên trang với log đo trong ngày.
5. **Báo cáo** `75-ket-qua-portfolio.md`:
   - bảng trước/sau từng khối, ảnh chụp trang;
   - danh sách chỗ cần sửa trong CV.
6. **Bạn** xem file trên máy, rồi tự commit và deploy Vercel. Sau khi deploy, tôi kiểm lại bản trên Vercel (chỉ đọc).

**Giữ nguyên các quyết định đã chốt:**
- bố cục "báo cáo chạy thử", nền tối xanh sân là mặc định;
- tiếng Việt mặc định, EN là bản dịch;
- chip tên khối màu trung tính;
- ghi rõ ảnh là dữ liệu mẫu;
- giữ khối "Chưa làm".

## 4. Ngoài phạm vi
- Không đổi bố cục, màu hay font của trang.
- Không sửa `paw-premier-house.html`, `lucky-money.html`, `og.png`.
- Không commit hay deploy repo portfolio.
- Không đụng code của Badminton Digital. Nếu lúc đo thấy lỗi, tôi ghi lại, không sửa trong kế hoạch này.

## 5. Câu hỏi chờ bạn quyết
1. **Phạm vi:**
   - (a) `badminton.html` + thẻ ở `index.html`, kèm danh sách chỗ cần sửa trong CV;
   - (b) chỉ `badminton.html`.

   Đề xuất: **(a)**. Người tuyển dụng thấy thẻ ở `index.html` trước khi bấm vào case study.
2. **Ảnh:**
   - (a) chụp lại cả 8 ảnh, thêm 1 ảnh lưới `/dat-san` (màn đáng khoe nhất hiện giờ);
   - (b) dùng lại 7 ảnh của README (`docs/readme/`, chụp 28/11);
   - (c) giữ ảnh 11/10.

   Đề xuất: **(a)**. Ảnh README có kích thước và khung khác bố cục trang.
3. **Khối "MỚI":**
   - (a) một khối gom theo nhóm như §2.1;
   - (b) tách thành 2 khối "Đặt sân & vận hành" và "Thanh toán & bảo mật".

   Đề xuất: **(a)**, trang không dài thêm nhiều.
4. **Câu về triển khai, vì Aiven ngừng gói miễn phí ngày 21/12:**
   - (a) viết đúng hiện trạng "Render free + Aiven", có dòng ghi chú rủi ro trong "Chưa làm";
   - (b) chờ bạn chốt hướng DB ở kế hoạch 73 rồi mới viết.

   Đề xuất: **(a)**, sửa một câu khi bạn đổi DB.
5. **Artifact cũ** trên claude.ai: cập nhật theo, hay bỏ (vì bạn dùng bản Vercel)?

   Đề xuất: **bỏ, không cập nhật**, để chỉ còn một nơi đúng.
6. **Đo lại test** trong ngày sửa, gồm service khoảng 17 phút và E2E: đồng ý?

   Đề xuất: **có**, theo quy tắc số liệu đo trong ngày.

## 6. Câu trả lời (30/11/2026)

Bạn duyệt theo đề xuất:
1. Sửa cả thẻ ở `index.html`, kèm danh sách chỗ cần sửa trong CV.
2. Chụp lại 8 ảnh, thêm ảnh lưới `/dat-san`.
3. Một khối "MỚI".
4. Viết đúng hiện trạng Render + Aiven, ghi rủi ro trong "Chưa làm".
5. Bỏ Artifact cũ, không cập nhật.
6. Đo lại test trong ngày.

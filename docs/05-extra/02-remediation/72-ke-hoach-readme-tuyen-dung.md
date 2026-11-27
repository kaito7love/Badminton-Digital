# Kế hoạch 72: README cho người tuyển dụng (P4 của kế hoạch 70)

Nhánh `docs/ke-hoach-72-readme-tuyen-dung`, cắt từ backup @ `3880d84`.
Trạng thái: **kế hoạch, chờ bạn duyệt.** Chưa sửa README.
Phạm vi: chỉ README, ảnh trong `docs/` và (nếu bạn đồng ý ở Q3) một script chụp ảnh. Không đụng `src/`, giao diện hay API.

## 1. README hiện tại (đo trên backup)

**Đã có (251 dòng):** badge CI, link bản demo, bảng tính năng theo vai trò, sơ đồ kiến trúc, đường đi của một yêu cầu, bảng "Những quyết định thiết kế đáng biết", bảng bộ test, mô tả 6 job CI, bảng coverage và hướng dẫn triển khai.

**Còn thiếu so với P4:**

| # | Vấn đề | Hậu quả với người đọc lướt |
|---|---|---|
| 1 | **Không có ảnh hay GIF nào** | Không biết sản phẩm trông ra sao nếu không mở bản demo, mà bản demo lần đầu phải chờ 30–60 giây |
| 2 | Điểm mạnh kỹ thuật nằm rải từ dòng ~107 trở xuống và **không link tới bằng chứng** | Câu "có kiểm thử bảo mật" không có gì chứng minh |
| 3 | Không có bảng tài khoản demo, chỉ ghi "in sẵn trên trang đăng nhập" | Phải chờ demo thức dậy mới biết đăng nhập bằng gì |
| 4 | Con số đã cũ | README ghi 1 079 test unit và 268 test bảo mật. Hiện tại là **1 118 và 319** sau kế hoạch 71. Coverage và "118 operation" cũng phải đo lại |

## 2. Việc sẽ làm

### R1. Khối "Xem nhanh" ngay dưới tiêu đề
- Một câu giới thiệu, link demo và cảnh báo "lần mở đầu chờ ~1 phút".
- **1 GIF luồng đặt sân:** khách chọn giờ trên `/dat-san` → đăng nhập → xác nhận → thấy lịch ở "Lịch của tôi".
- GIF rộng 960 px, khoảng 10–15 giây, **≤ 3 MB**.

### R2. Bộ 4 ảnh (lưới 2×2) và 1 ảnh điện thoại
1. `/dat-san`: lưới giờ trong ngày và sơ đồ mặt bằng sân
2. Màn hình sân của nhân viên: sân đang chơi, thêm phụ kiện, chốt hoá đơn
3. Báo cáo doanh thu của admin, có biểu đồ
4. `/thi-dau`: bảng đấu hoặc chấm điểm trực tiếp
5. Điện thoại 390 px: `/dat-san` một sân một lúc, có thanh tóm tắt và thanh tab

Tất cả chụp ở chế độ tối (giao diện mặc định), từ **dữ liệu seed demo**, và ghi chú thích như vậy.
- Lưu vào `docs/readme/` dạng `.jpg` đã nén, tổng **≤ 2,5 MB** cả GIF thì ≤ 5,5 MB.
- Ảnh trong README có `alt` tiếng Việt mô tả nội dung.

### R3. Mục "Điểm nhấn kỹ thuật"
Gồm 6 dòng, mỗi dòng một câu và link tới tài liệu chứng minh có sẵn trong repo:

| Điểm nhấn | Nội dung một câu | Link bằng chứng |
|---|---|---|
| Bảo mật | Kiểm thử bảo mật có hệ thống; phiên theo từng thiết bị, xoay refresh token; khoá theo tài khoản; CSP | Báo cáo 33, 38, 68 |
| Tách dịch vụ thi đấu | Cổng ký lại token ES256 cho từng yêu cầu, quyền cắt theo vai trò; outbox ký HMAC, không mất sự kiện | Kế hoạch 23, tài liệu `services/competition-service/docs/` |
| Logic tiền | Tính phí giao khoảng giờ cao điểm; chuyển sân cộng dồn tiền; huỷ hoá đơn không xoá lịch sử; webhook đóng khi lỗi; IPN của VNPay | Kế hoạch 14, mục Money flows trong `CLAUDE.md` |
| Giờ chi nhánh và ca nửa đêm | Mọi mốc "hôm nay / đã qua" tính theo múi giờ chi nhánh; có test 23:59, 00:30; chơi qua 0h thì doanh thu vào ngày sau | Báo cáo 71 E5 và E6 |
| Kiểm thử | Unit; tầng bảo mật chạy trên MySQL thật; E2E Playwright ở 2 cỡ màn hình; fixture lấy từ response thật; k6 | Báo cáo 70 P2, 70 P3, 46 |
| Triển khai và vận hành | Một container chạy 2 tiến trình trên Render, MySQL Aiven qua TLS, reset mỗi đêm; log JSON có `requestId`; Sentry đã lọc dữ liệu cá nhân; backup có manifest | `docs/DeploymentGuide.md` (báo cáo 69 nằm trên nhánh `test/kiem-thu-truoc-khi-len-host`, chưa merge vào backup, nên không link được) |

Bảng "Những quyết định thiết kế đáng biết" hiện có vẫn giữ nguyên. Mục mới chỉ trỏ tới bằng chứng, không lặp lại nội dung bảng đó.

### R4. Bảng tài khoản demo
Giống hệt khối trên trang đăng nhập (`LoginPage.jsx#DEMO_ACCOUNTS`):
- 2 quản lý chi nhánh, 3 nhân viên và khách `0903333333`, kèm mật khẩu. Các mật khẩu này vốn đã công khai trong seeder.
- Admin ghi "mật khẩu không công khai". Bản live dùng `DEMO_ADMIN_PASSWORD` bí mật.
- Ghi chú:
  - Tài khoản demo không đổi được mật khẩu.
  - Dữ liệu tự khôi phục lúc 03:00.
  - Khách demo **cố ý chưa có điểm trình** (để thấy luồng tự đánh giá).

### R5. Đo lại con số
Đo trên nhánh, ghi rõ ngày đo:
- Số test: unit, bảo mật, Vitest, dịch vụ thi đấu
- Coverage
- Số operation API (`docs:build`)
- Số bảng CSDL

### R6. Sắp lại thứ tự
Thứ tự mới:
1. Tiêu đề
2. Xem nhanh (GIF)
3. Ảnh
4. Điểm nhấn kỹ thuật
5. Tài khoản demo
6. Phần cũ (Giới thiệu → Tài liệu dự án), cập nhật Mục lục cho khớp

Không xoá nội dung cũ nào, chỉ dời chỗ và cập nhật con số.

## 3. Cách làm ảnh
- Dựng server giống Render (backend phục vụ bản build, `DEMO_MODE=true`) trên một DB mới đã migrate và seed demo. Dịch vụ thi đấu chạy kèm để chụp `/thi-dau`.
- Chụp bằng Playwright, đã có trong `e2e/`, ở 1440×900 và 390×844.
- GIF ghép từ các khung hình của luồng đặt sân. Bộ mã hoá GIF là thư viện Node (`gifenc`), không cần ffmpeg (máy này không có).
- Ảnh có giờ hiện tại (lưới đặt sân), nên chụp ban ngày để lưới có cả ô trống lẫn ô đã đặt.

## 4. Cách kiểm
- Mọi link tương đối trong README trỏ tới file có thật: kiểm bằng script, liệt kê từng link.
- Xem README đã render ở laptop và điện thoại. GitHub giới hạn bề ngang, nên lưới ảnh phải dễ đọc ở 390 px.
- Đếm dung lượng ảnh và GIF so với giới hạn ở R2.
- Con số trong README khớp lần chạy thật, ghi kèm lệnh đo.
- Không file nào ngoài README, `docs/readme/` và (nếu Q3 đồng ý) script chụp bị đổi.

## 5. Câu hỏi chờ bạn quyết
1. **Ngôn ngữ** (Q5 cũ của kế hoạch 70):
   - (a) chỉ tiếng Việt
   - (b) thêm `README.en.md`: bản tiếng Anh của phần đầu (Xem nhanh, ảnh, điểm nhấn, tài khoản demo), phần còn lại link về bản tiếng Việt
   - (c) dịch đầy đủ

   Đề xuất: **(b)**. Bạn nộp được cho công ty nước ngoài mà không phải duy trì hai bản dài.
2. **4 màn hình ở R2** đã đúng ý chưa? Có muốn thay màn hình nào không, ví dụ thay báo cáo bằng POS bán lẻ?
3. **Script chụp ảnh** có commit vào repo không (`e2e/scripts/readme-shots.js`, thêm `gifenc` vào devDependencies của `e2e/`)? Nếu có thì P6 và các lần sau chụp lại chỉ cần một lệnh. Nếu không thì script chỉ nằm trong scratchpad. Đề xuất: **commit**.
4. **Ảnh chụp từ backup, mới hơn bản live `main`.** Trước P0, người xem có thể thấy trong ảnh vài thứ bản live chưa có, ví dụ tab "Đơn online". Bạn chấp nhận được không (vì P0 làm ngay sau), hay muốn chỉ chụp màn hình có ở cả hai bản?
5. **In mật khẩu demo trong README** như trang đăng nhập (trừ admin) được không?

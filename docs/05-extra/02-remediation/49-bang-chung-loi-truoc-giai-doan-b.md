# 49 — Bằng chứng lỗi trước giai đoạn B

> Ngày: 18/11/2026 · Nguồn: báo cáo review [47](47-review-pm-du-an.md), mục R3 và N1.
> Mục đích: lưu **bằng chứng chạy thật** để sau khi sửa (kế hoạch [50](50-ke-hoach-giai-doan-b.md)) chạy lại đúng các lệnh này và so sánh trước/sau.
> Mọi tệp bằng chứng nằm trong [49-anh/](49-anh/). Chưa sửa dòng code nào.

Môi trường đo: nhánh `docs/giai-doan-b-bang-chung` tách từ `backup/main-truoc-giai-doan-a` @ `6e51353`; backend `:5000`/`:5071` dùng DB tạm `bd_k6_46` (dữ liệu seed demo); Vite `:5174`; Chrome 157 headless qua CDP.

---

## 1. R3 — Một tài khoản chỉ giữ được một thiết bị

**Tệp:** [49-anh/r3-dang-nhap-2-thiet-bi.txt](49-anh/r3-dang-nhap-2-thiet-bi.txt) (kết quả thô của lệnh curl).

Các bước đã chạy với khách demo `0903333333`:

| # | Bước | Kết quả đo được |
|---|---|---|
| 1 | Thiết bị A đăng nhập | 200, nhận access + refresh token |
| 2 | Thiết bị B đăng nhập cùng tài khoản | 200, nhận cặp token mới |
| 3 | A gọi `/auth/me` bằng access token cũ | 200 — còn dùng được (tối đa 15 phút) |
| 4 | A làm mới phiên bằng refresh token của mình | **401 "Refresh Token không hợp lệ hoặc tài khoản đã bị khóa."** |

**Kết luận:** đăng nhập ở thiết bị B làm refresh token của A vô hiệu. Tối đa 15 phút sau, A bị đá ra màn hình đăng nhập mà không có lý do hiển thị. Nguyên nhân khớp với mã: `users` chỉ có **một** cột `refresh_token` (`AuthService.js` dòng 97 ghi đè khi login).

**Chạy lại để kiểm tra sau khi sửa:** lặp bước 1–4. Kết quả mong đợi sau R3: bước 4 trả **200** và token mới.

Giới hạn của bằng chứng: đo bằng API, chưa quay lại cảnh hai trình duyệt thật. Kịch bản UI hai thiết bị sẽ thêm ở giai đoạn B khi có bản sửa để so sánh.

## 2. N1 — `alert()` gốc của trình duyệt

**Số liệu (đếm bằng `grep`):** [49-anh/alert-danh-sach-file.txt](49-anh/alert-danh-sach-file.txt)

- 43 lời gọi `alert(` thật trong **15 trang/tab** của `frontend/src/pages` (hai dòng khác trong `InlineNotice.jsx` và `InlineNotice.test.jsx` là chú thích và test XSS, không tính).
- Hai trang phía khách còn dùng: `Cart/CartPage.jsx:98`, `Orders/OrderDetailPage.jsx:137`.
- Lệnh đếm lại: `grep -rn "alert(" frontend/src --include=*.jsx | grep -v InlineNotice`.

**Chứng minh hộp thoại thật xuất hiện** (Chrome thật, đăng nhập admin, trang Cài đặt, nhập 150 % rồi bấm "Lưu cài đặt"):

- Log CDP: [49-anh/alert-settings-log.json](49-anh/alert-settings-log.json) — sự kiện `Page.javascriptDialogOpening`, `type: "alert"`, nội dung "Mức giảm giá tay tối đa của nhân viên phải là số từ 0 đến 100."
- Ảnh trước khi bấm: [49-anh/alert-settings-1-truoc-khi-bam.png](49-anh/alert-settings-1-truoc-khi-bam.png)
- Ảnh sau khi đóng hộp thoại: [49-anh/alert-settings-2-sau-khi-dong-hop-thoai.png](49-anh/alert-settings-2-sau-khi-dong-hop-thoai.png)
- Kịch bản chạy lại: `node docs/05-extra/02-remediation/49-anh/chup-alert.js` (cần backend `:5000`, Vite `:5174`, Chrome).

Ghi chú: Chrome headless không vẽ hộp `alert` vào ảnh chụp, nên bằng chứng "hộp thoại có mở" là **log sự kiện CDP**, không phải ảnh. Hộp thoại này chặn luồng trang cho đến khi bấm OK — script phải bỏ `await` ở bước bấm nút, chính điều đó cũng là minh chứng.

## 3. Quan sát chưa kết luận

> **Chủ dự án (18/11/2026): trang Cài đặt hệ thống của admin chưa làm xong, bỏ qua.** Ảnh/log `alert` ở trên chỉ dùng để chứng minh cơ chế; trang Cài đặt (3 lời gọi) và thẻ "Giờ mở cửa" trống **không** tính vào phạm vi sửa. Còn 40 lời gọi ở 14 trang/tab.

Ảnh trang Cài đặt cho thấy thẻ **"Giờ mở cửa" trống** trong DB tạm. Chưa biết do DB tạm thiếu `operating_hours` hay do giao diện không hiển thị khi thiếu. Chưa điều tra; sẽ kiểm tra trên DB seed sạch trước khi gọi là lỗi.

## 4. Chưa chụp

- Nhắc lịch qua email (I1) và màn hình chính sách: là **tính năng chưa có**, không có gì để chụp; chỉ ghi nhận "không có" trong kế hoạch 50.

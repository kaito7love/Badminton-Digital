# Kết quả kế hoạch 77, đợt 2: trợ lý thi đấu cho khách

Kế hoạch: [77-ke-hoach-tro-ly-ao.md](77-ke-hoach-tro-ly-ao.md) §3.2. Đợt 1: [77-ket-qua-tro-ly-ao-dot-1.md](77-ket-qua-tro-ly-ao-dot-1.md).
Bạn bảo làm ngay ("làm tiếp đợt 2 đi rồi tôi test luôn", 01/12/2026), thay cho Q8 cũ (chờ xem đợt 1).
Nhánh `feat/tro-ly-ao-dot-2`, cắt từ `backup/main-truoc-giai-doan-a` @ `c2a494d`. **Chưa merge**, chờ bạn test.

## Kết luận

Khách đã đăng nhập có nút "✦ Trợ lý" trên các trang khách. Bot hỏi đáp được về:
- giải đang mở;
- buổi giao lưu sắp tới;
- đăng ký và điểm trình của chính mình;
- luật thi đấu: vì sao không đăng ký được, rút đăng ký, lệ phí và giữ chỗ 15 phút, đồng đội.

Chạy thật đầu–cuối với dịch vụ thi đấu thật (dữ liệu `seed:demo`) và **model giả**. Gemini thật vẫn chờ khoá của bạn, như đợt 1.

## 1. Đã làm

| Phần | Nội dung |
|---|---|
| Service | 5 công cụ của khách: `giai_dang_mo`, `giao_luu_sap_toi`, `dang_ky_cua_toi`, `diem_trinh_cua_toi`, `luat_thi_dau`. Gọi qua cổng thi đấu sẵn có bằng token của khách, không bao giờ kèm chi nhánh. Phần rút gọn mới (`competitionSummaries.js`) bỏ tên, SĐT, năm sinh, id đồng đội. Prompt riêng "Trợ lý thi đấu"; khách gửi `X-Branch-Id` thì 400. Tài liệu `knowledge/thi-dau.md` gồm 12 mục, viết theo code của competition-service (mã lỗi `NEEDS_ASSESSMENT`, `NOT_ELIGIBLE`, `WITHDRAW_LOCKED`, `GUEST_LIMIT`, `PAYMENT_UNAVAILABLE`; giữ chỗ `HOLD_TTL_MINUTES` = 15) |
| Backend | Cổng `/assistant/chat` nhận thêm vai trò `customer`; vai trò khác vẫn 403. Postman cập nhật mô tả; OpenAPI vẫn 138 |
| Giao diện | Nút đặt trong `SiteHeader`: hiện cho khách khi thi đấu đang bật, **ẩn ở `/dat-san`** vì thanh tóm tắt cố định ở đó. Dựng ở `body`, cao hơn nút lên-đầu-trang và thanh tab dưới. Khung chat đổi tên, lời giới thiệu và câu gợi ý theo vai trò. Trạng thái trợ lý được nhớ 60 giây, vì header bên khách dựng lại theo từng trang |
| Bộ câu hỏi | Thêm 9 câu cho khách (C01–C09), chấm bằng đáp án lấy từ API thi đấu. Có câu đòi SĐT người khác, đòi doanh thu, đòi "đăng ký giúp" |
| Tài liệu | DeploymentGuide §3.1c, README của service |

## 2. Số đo (01/12/2026)

| Bộ | Kết quả | So với đợt 1 |
|---|---|---|
| Jest backend | **1.135 / 1.135** | +1 |
| Tầng bảo mật (MySQL thật, DB mới) | **331 / 331** | +2 (thay 1 test khách cũ bằng 3 test) |
| Vitest | **749 / 749** | +1 |
| assistant-service unit | **84 / 84** | +21 |
| Lint (backend, service, file frontend mới) | sạch | |

Test bảo mật mới:
- khách chỉ được đưa đúng 5 công cụ thi đấu và prompt thi đấu;
- khách cố gọi công cụ nhân viên thì bị từ chối;
- khách gửi `X-Branch-Id` thì app trả 403;
- dịch vụ thi đấu tắt thì công cụ báo lỗi rõ;
- **lớp hai**: gọi thẳng service khai vai trò nhân viên nhưng token là của khách, app chính vẫn trả 403 cho dữ liệu vận hành.

## 3. Bấm thật (khách demo `customer@badminton.com`, chưa có điểm trình)

- **Laptop, `/thi-dau`:** nút hiện; khung "Trợ lý thi đấu" có 4 câu gợi ý của khách. Hỏi "Giải nào đang mở đăng ký?" thì công cụ lấy đúng 6 giải từ dịch vụ thi đấu, kèm nguồn "Thi đấu".
- **Điện thoại 375 px:**
  - nút Trợ lý (275,647), nút lên-đầu-trang (322,713) và thanh tab (y 772) **không đè nhau**; không có cuộn ngang;
  - khung phủ kín màn hình, ô nhập không bị che;
  - lịch sử chat còn khi chuyển từ `/thi-dau` sang `/my-rating`;
  - không có lỗi console.
- **`/dat-san`:** không có nút Trợ lý.
- **Nhân viên vẫn như đợt 1:** hỏi về sân thì gọi `tinh_trang_san`; hỏi về giải thì không có công cụ thi đấu nào được đưa cho model.
- **Lỗi tìm được khi chạy thật, đã sửa:**
  - `giai_dang_mo` trả 500 vì đọc nhầm `ctx.args`. Một lần sửa trước đó không áp được do file xuống dòng CRLF; test đơn vị không bắt được vì chưa chạy công cụ này qua `runTool`.
  - Đã sửa, thêm test chạy **mọi** công cụ của khách qua `runTool`, chạy lại: 5/5 câu hỏi đúng công cụ.

## 4. Chưa làm / giới hạn

- **Gemini thật** cho cả 39 câu (30 đợt 1 + 9 đợt 2): cần khoá của bạn.
- Link nguồn trỏ tới trang chung (`/thi-dau`, `/my-rating`, `/my-tournaments`). Link tới từng giải (`/thi-dau/giai/<id>`) chỉ có trong dữ liệu gửi cho model, chưa thành chip.
- `CLAUDE.md` chưa thêm mục trợ lý: cần bạn cho phép.

## 4b. Sửa sau góp ý của bạn (02/12/2026): câu trả lời đọc được

Bạn góp ý: câu trả lời đang là dữ liệu API thô, người dùng không đọc được.

- **Mới: `src/tools/present.js`.**
  - Mỗi công cụ (8 của nhân viên, 5 của khách) có một hàm trình bày riêng, biến kết quả thành câu tiếng Việt.
  - Chỉ dùng cú pháp mà khung chat hiển thị được: đoạn văn, gạch đầu dòng, **đậm**.
  - Ngày viết dd/mm/yyyy, tiền viết `200.000 đ`, danh sách dài bị cắt và báo còn bao nhiêu mục.
  - Lỗi công cụ được đổi thành câu dễ hiểu.
- **Dùng ở hai chỗ:**
  - **Model giả:** trước đây in JSON, giờ in câu trả lời đã trình bày, kèm dòng "(Chế độ chạy thử…)".
  - **Model thật (Gemini):** bình thường tự viết câu trả lời. Nếu model gọi công cụ xong mà trả câu rỗng, lõi dùng phần trình bày này thay cho "chưa trả lời được".
- **"Món nào sắp hết hàng?"** chỉ liệt kê món sắp hết; các món còn đủ chỉ được đếm.
- **Lỗi tìm được khi đọc code, đã sửa:** công cụ `lich_su_phien` đọc múi giờ từ chỗ không có giá trị, nên dùng giờ của máy chủ. Trên Render (UTC), giờ phiên chơi sẽ lệch 7 tiếng. Đã có test.
- **Test:**
  - assistant-service unit: **113 / 113** (+29, `tests/unit/present.test.js`). Mọi công cụ chạy thật qua `runTool`, rồi kiểm chữ trả ra: không JSON, không dữ liệu cá nhân, không dấu `, đúng con số.
  - Bảo mật trợ lý (`assistant.security.test.js`, MySQL thật): **12 / 12**.
  - Lint sạch.
- **Bấm thật (02/12):**
  - Khách trên laptop và điện thoại 375 px hỏi 5 câu: giải đang mở, điểm trình, giao lưu, đăng ký của tôi, rút đăng ký. Câu nào cũng ra danh sách đọc được.
  - Nhân viên hỏi qua API 4 câu: tình trạng sân, lịch đặt hôm nay, món sắp hết, chuyển sân.
- **Ghim `mysql2` 3.24.4 (bạn đồng ý "Ghim 3.24.4", 02/12):**
  - Lockfile của assistant-service từng kéo về `mysql2` 3.26.0, trong khi competition-service dùng 3.24.4. Bản 3.26 từ chối lần xác thực mật khẩu đầu tiên với MySQL 8 nếu kết nối không có TLS. Hậu quả: trợ lý không khởi động được ngay sau khi MySQL vừa bật lại; với docker compose thì hỏng nếu trợ lý kết nối trước backend. Trên Render không bị, vì Aiven có TLS.
  - Đã ghim đúng `3.24.4` (không dấu `^`) trong `package.json` và lockfile.
  - Đã kiểm: xoá cache xác thực của MySQL (`FLUSH PRIVILEGES`) thì bản 3.26.0 **hỏng** khi kết nối lần đầu, bản 3.24.4 **kết nối được**. Xoá cache xong rồi khởi động lại cả môi trường :5196: trợ lý lên bình thường.
  - `npm audit` trước và sau khi ghim giống hệt nhau (7 mục mức trung bình ở các gói khác, không có mục nào của `mysql2`).
  - Test: unit 113/113, integration trên MySQL thật 5/5.

## 5. Môi trường để bạn test (đang chạy)

- **Địa chỉ:** http://127.0.0.1:5196 (backend nhánh này + bản build giao diện). Bên dưới có competition-service `:5114` và assistant-service `:5113`.
- **DB:** `bd_k77b_walk_test` (seed + 9 lịch đặt demo), `bd_k77b_comp_test` (`seed:demo`), `bd_k77b_asst_test`.
- **Tài khoản:**
  - khách: `customer@badminton.com` / `Customer@123` (chưa có điểm trình, cố ý);
  - nhân viên: `employee@badminton.com` / `Employee@123`;
  - quản lý: `manager.q3@badminton.com` / `Manager@123`;
  - admin: `admin@badminton.com` / `Admin@123`.
- **Model hiện là giả:** từ 02/12, câu trả lời là dữ liệu công cụ đã trình bày thành danh sách đọc được (§4b), chưa phải câu văn do AI viết.
- **Muốn dùng Gemini thật:**
  1. Điền `AI_API_KEY` và `AI_MODEL` vào `services/assistant-service/.env` trong worktree đợt 2.
  2. Khởi động lại bằng `k77b-env.sh`: script tự dùng Gemini khi thấy khoá.

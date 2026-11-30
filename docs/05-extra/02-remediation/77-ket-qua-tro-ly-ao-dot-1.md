# Kết quả kế hoạch 77, đợt 1: trợ lý vận hành (assistant-service)

Kế hoạch: [77-ke-hoach-tro-ly-ao.md](77-ke-hoach-tro-ly-ao.md). Nhánh `feat/tro-ly-ao-dot-1`, cắt từ `backup/main-truoc-giai-doan-a` @ `3771322`, chưa merge (Q9: chỉ merge vào backup, khi bạn duyệt).

## Kết luận

Đợt 1 chạy được từ đầu đến cuối với **model giả**. Phần duy nhất chưa làm được là **chạy bộ câu hỏi với Gemini thật**, vì cần khoá của bạn (Q6).

Những gì đã chứng minh bằng test và bấm thật:
- Trợ lý **không biết nhiều hơn người đang chat**:
  - quản lý chi nhánh 2 không lấy được số của chi nhánh 1, kể cả khi gateway bị qua mặt;
  - nhân viên không có công cụ doanh thu;
  - token đã đăng xuất thì trợ lý không lấy được gì.
- **Dữ liệu gửi cho model không có tên, số điện thoại hay email khách.** Kiểm trên MySQL thật bằng một khách tự tạo có tên và số riêng.
- **Bot chết thì app vẫn chạy.** Service tắt hoặc chậm thì gateway trả 503 hay 504, các route khác vẫn 200, khung chat báo "Không kết nối được trợ lý". Cấu hình sai thì app vẫn khởi động (Q1).

## 1. Đã làm

| Phần | Nội dung |
|---|---|
| `services/assistant-service/` (mới) | Express + pino. Lõi gọi công cụ (`core/loop.js`): tối đa 5 vòng, mỗi vòng 4 công cụ. Lớp chuyển đổi nhà cung cấp: `gemini` (SDK `@google/genai` 3.1.0, ghim) và `fake` (Q10). 9 công cụ chỉ đọc, chọn theo vai trò, schema chặt (ajv). Phần rút gọn kết quả bỏ dữ liệu cá nhân. Tài liệu nghiệp vụ 22 mục. DB riêng chỉ có 2 bảng đếm (Q3), giữ chỗ bằng một câu UPDATE có điều kiện. Dockerfile, `.env.example`, README |
| Backend `integrations/assistant/` | `config.js` (thiếu hoặc sai thì tắt và ghi cảnh báo), `client.js` (timeout 45 giây, ngắt mạch 5 lỗi / 30 giây), `gateway.js`: `GET /assistant/status`, `POST /assistant/chat` (chỉ nhân viên, 20 tin / 10 phút / tài khoản; 401 của service đổi thành 502) |
| Postman, OpenAPI | Thêm nhóm `29 · Assistant`. `docs:build` giờ đọc cả router của gateway: **138 operation** (trước 136), khớp 1-1 |
| Frontend `features/assistant/` | Nút nổi "✦ Trợ lý" trong khu nhân viên. Khung chat là chunk riêng, tải khi mở lần đầu. Câu hỏi gợi ý theo vai trò; nguồn hiện dạng chip, chỉ chấp nhận đường dẫn nội bộ; markdown an toàn (không HTML thô). Lịch sử giữ theo người dùng trong `sessionStorage`. Bẫy Tab, Esc đóng và trả tiêu điểm. Có cả nền sáng lẫn nền tối; trên điện thoại khung phủ cả màn hình |
| Triển khai | docker-compose: service `assistant` sau `--profile assistant` + `mysql-init/02-assistant.sql`. Image Render chứa service, `demo-entrypoint.sh` chỉ chạy khi đủ `ASSISTANT_DB_NAME` + `AI_API_KEY` + `AI_MODEL`; secret chung sinh lúc khởi động; khoá AI bị xoá khỏi môi trường của backend. `demo-reset` có thêm bước cho DB trợ lý, bỏ qua nếu thiếu secret |
| CI | Job mới `assistant-service` (lint + test, MySQL, không cần khoá). `backend-security` cài thêm thư viện của service. `docker-build` build image service, kiểm image Render có service và không lọt `.env` / tests, kiểm `compose --profile assistant` |
| Tài liệu | `DeploymentGuide.md` thêm §3.1c và §4.3c; README của service |

## 2. Số đo (01/12/2026)

| Bộ | Kết quả | So với trước |
|---|---|---|
| Jest backend | **1.134 / 1.134** | +16 (gateway) |
| Tầng bảo mật (MySQL thật, DB mới migrate + seed) | **329 / 329** | +10 (trợ lý) |
| Vitest | **748 / 748** | +17 (logic khung chat) |
| assistant-service | **68 / 68** (63 unit + 5 MySQL thật) | mới |
| Lint | backend, service, file frontend mới: sạch. 21 cảnh báo cũ ở các file frontend khác, không đụng tới | |

**Tải nhẹ qua gateway thật, model giả:**
- 40 lượt chat: p50 508 ms, p95 905 ms.
- Tin thứ 21 trong 10 phút của cùng tài khoản bị chặn `429 ASSISTANT_RATE_LIMITED`. Tài khoản nhân viên đã hỏi 3 câu lúc bấm thử, nên bị chặn đúng 3 tin cuối.
- Log của service xác nhận: không có nội dung câu hỏi hay câu trả lời.

**RAM (Q5):**
- Đo trên máy Windows, không phải trong container: service trợ lý khoảng **84–89 MB** sau 41 lượt chat. Nạp thêm SDK Gemini tốn khoảng 6 MB.
- Các tiến trình khác lúc đo: backend khoảng 130–140 MB; competition-service khoảng 95 MB bộ nhớ riêng.
- Ba tiến trình cộng lại ước khoảng 320 MB trên 512 MB, nhưng **chưa đo trong container**: Docker daemon trên máy không chạy và tôi không tự bật.

## 3. Bấm thật (Chrome trong app, laptop và điện thoại 375 px)

- Nhân viên:
  - hỏi lịch đặt thì có trả lời kèm chip "Đặt Sân"; bấm chip thì sang `/bookings` và khung đóng lại;
  - mở lại thấy lịch sử còn;
  - Tab không chạy ra khỏi khung, Esc đóng khung và tiêu điểm về nút.
- Quản lý chi nhánh Quận 3 hỏi doanh thu 7 ngày ra số của chi nhánh 2, kèm nguồn "Báo Cáo".
- Điện thoại: khung phủ 375 × 812, ô nhập không bị thanh dưới che, không có thanh cuộn ngang. Nền sáng đọc rõ.
- Service chết (backend thứ hai trỏ vào cổng trống): khung báo "Không kết nối được trợ lý.", trang Quản Lý Sân vẫn chạy, đồng hồ sân vẫn đếm.
- **Lỗi tìm được khi bấm, đã sửa:** nút "Trợ lý" (dựng ở `body`) nổi đè lên nền tối của hộp thoại "Trả Đồ Dư". Đã chuyển nút vào cùng ngữ cảnh xếp lớp với các hộp thoại của trang. Khung chat vẫn dựng ở `body` để phủ được thanh dưới trên điện thoại. Đo lại: điểm giữa nút giờ thuộc lớp nền của hộp thoại.

## 4. Khác với kế hoạch

- **Link nguồn** trỏ tới trang (`/reports`, `/bookings`…), **không kèm bộ lọc**, vì trang Báo Cáo hiện không đọc tham số trên URL. Muốn mở đúng khoảng ngày thì phải sửa trang Báo Cáo, việc đó ngoài phạm vi.
- **Tài liệu nghiệp vụ** đi qua công cụ `huong_dan_nghiep_vu` (trả 2 mục khớp nhất) thay vì nhét cả vào system prompt. Lý do: gói free giới hạn token mỗi phút, mà mỗi lượt gọi model 2–3 lần.
- **`render.yaml` không đổi.** Thêm biến `sync: false` vào Blueprint đang chạy có thể làm Render hỏi lại lúc đồng bộ. Ba biến của trợ lý được ghi trong DeploymentGuide §4.3c để bạn điền tay khi bật.

## 5. Còn lại

1. **Bộ câu hỏi với Gemini thật** (`npm run eval`, 30 câu, chấm bằng đáp án lấy từ API):
   - đã chạy thử khung chấm với model giả;
   - cần bạn tạo khoá trên Google AI Studio, chọn model có trong gói free, đặt vào `services/assistant-service/.env`;
   - tôi sẽ chạy trên server thử ở máy và báo tỷ lệ đạt, kèm từng câu trượt.
2. **Đo RAM trong container** trước khi bật trên Render. Hoặc bạn bật Docker Desktop để tôi đo, hoặc bật thẳng trên Render rồi theo dõi Metrics.
3. **CLAUDE.md** chưa thêm mục trợ lý: cần bạn cho phép.
4. **Đối chiếu WF:** `WF-Admin.md` §6 còn ghi "`booking_policy` và `notification_policy` chưa có màn hình", nhưng trang Cài Đặt đã có cả hai (kế hoạch 62). Tôi không sửa WF (ngoài phạm vi). Tài liệu nghiệp vụ của trợ lý đã viết theo code.
5. **Môi trường thử đang chạy** (để tới khi bạn bảo tắt):
   - :5194 (backend nhánh này + bản build, DB `bd_k77_walk_test`);
   - :5111 (service trợ lý, model giả, DB `bd_k77_asst_walk_test`);
   - :5195 (backend trỏ trợ lý vào cổng trống);
   - các DB `bd_k77_sec_test`, `bd_k77_sec2_test`, `bd_k77_asst_test`, `bd_k77_asst_reset_test`.

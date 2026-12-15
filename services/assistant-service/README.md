# assistant-service — trợ lý ảo (kế hoạch 77)

Trợ lý ảo của Badminton Digital, hai vai:
- **Trợ lý vận hành** cho nhân viên (đợt 1): hỏi số liệu bằng câu thường ("doanh thu 7 ngày qua?", "món nào sắp hết?", "ngày mai có bao nhiêu lịch chờ xác nhận?") và tra cách làm nghiệp vụ ("chuyển sân giữa chừng thì tính tiền thế nào?").
- **Trợ lý thi đấu** cho khách đã đăng nhập (đợt 2): "giải nào đang mở đăng ký?", "tôi đã đăng ký những gì?", "vì sao tôi không đăng ký được giải?".

Mỗi vai có prompt riêng và bộ công cụ riêng; server chọn theo vai trò trong token.

## Thiết kế trong một đoạn

- **Service riêng, chết không kéo app sập.** App chính gọi vào qua `backend/src/integrations/assistant/` (timeout 45 giây, ngắt mạch sau 5 lỗi liên tiếp). Service chết, cấu hình sai hoặc hết lượt thì chỉ khung chat báo "tạm ngưng".
- **Chỉ đọc, không biết nhiều hơn người dùng.** Service **không có DB nghiệp vụ**. Model muốn dữ liệu thì gọi công cụ, và công cụ gọi lại API app chính bằng **chính token của người đang chat**. Vì vậy vai trò, chi nhánh và validator vẫn do app chính quyết. Thêm vào đó, server chỉ đưa cho model những công cụ mà vai trò đó được dùng (`src/tools/registry.js`).
- **Không lưu hội thoại.** Trình duyệt giữ lịch sử trong `sessionStorage` và gửi kèm vài lượt gần nhất. DB riêng chỉ có hai bảng đếm lượt (`usage_daily`, `usage_user`).
- **Đổi nhà cung cấp AI bằng biến.** Lõi (`src/core/loop.js`) chỉ biết giao diện chung, mỗi nhà cung cấp là một adapter trong `src/providers/`: `gemini` (mặc định, gói free) và `fake` (test / thử giao diện, cấm ở production).
- **Câu trả lời luôn đọc được** (`src/tools/present.js`): mỗi công cụ có một hàm trình bày kết quả thành câu tiếng Việt, gồm danh sách, chữ đậm, ngày dd/mm/yyyy và tiền `200.000 đ`. Model giả dùng nó thay cho JSON. Model thật tự viết câu trả lời; nếu nó gọi công cụ xong mà trả câu rỗng, lõi dùng phần trình bày này.
- **Dữ liệu ra ngoài đã rút gọn** (`src/tools/summaries.js`): chỉ tên sân, giờ, trạng thái, số tiền, tên món. Không có tên, số điện thoại hay email khách, cũng không có tên nhân viên.

## Công cụ (đợt 1)

| Công cụ | Vai trò | Gọi |
|---|---|---|
| `tong_quan_hom_nay`, `doanh_thu`, `san_chay_nhieu`, `mon_ban_chay` | admin, branch_manager | `/reports/*` |
| `ton_kho`, `lich_dat`, `tinh_trang_san`, `lich_su_phien` | cả ba vai trò nhân viên | `/inventory/*`, `/bookings`, `/courts`, `/sessions/history` |
| `huong_dan_nghiep_vu` | cả ba | `knowledge/nghiep-vu.md` (tra theo mục, đối chiếu với code ngày 01/12/2026) |

**Đợt 2, khách** (qua cổng thi đấu sẵn có `/api/v1/competition/*`, không bao giờ kèm chi nhánh):

| Công cụ | Gọi |
|---|---|
| `giai_dang_mo`, `giao_luu_sap_toi` | `/competition/public/tournaments`, `/competition/public/sessions` |
| `dang_ky_cua_toi` | `/competition/me/tournaments`, `/competition/me/sessions` (chỉ của chính khách — service thi đấu lấy người chơi từ token) |
| `diem_trinh_cua_toi` | `/competition/me` (chỉ điểm, không tên / SĐT / năm sinh) |
| `luat_thi_dau` | `knowledge/thi-dau.md` |

Chỉ admin có thêm tham số `chiNhanhId`. Với các vai trò khác, gửi tham số đó là sai schema. Nếu ai đó qua mặt được lớp này, app chính vẫn trả 403.

## Chạy

```bash
cp .env.example .env     # điền AI_API_KEY, AI_MODEL, ASSISTANT_SHARED_SECRET, APP_BASE_URL, DB_*
npm install
npm run migrate
npm start                # 127.0.0.1:5110
```

Phía backend đặt `ASSISTANT_SERVICE_URL=http://127.0.0.1:5110` và `ASSISTANT_SHARED_SECRET` cùng giá trị. Chạy thử giao diện mà chưa có khoá: `AI_PROVIDER=fake`.

## Kiểm thử

- `npm test`:
  - phần unit không cần mạng;
  - phần integration cần MySQL thật: `TEST_DB_NAME=<db có chữ "test">`.
- `backend/tests/assistantGateway.test.js`: gateway (tắt, sai cấu hình, service chết / chậm / 401, ngắt mạch, giới hạn).
- `backend/tests-security/assistant.security.test.js`: app thật + MySQL thật + service thật, model giả. Kiểm phân quyền chéo chi nhánh, lớp chặn thứ hai, không lọt dữ liệu cá nhân và token đã đăng xuất.
- `npm run eval`: khoảng 30 câu hỏi thật với **model thật**, chấm bằng cách tự gọi API lấy đáp án rồi so từng con số. Chỉ chạy với server trên máy.

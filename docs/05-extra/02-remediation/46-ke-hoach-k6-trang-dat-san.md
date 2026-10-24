# Kế hoạch 46: k6 phủ lưới ngày của trang Đặt sân và thông báo khách

- **Ngày:** 18/10/2026.
- **Trạng thái:** **đã duyệt, code xong, đo xong một phần — chờ chủ dự án duyệt merge.** Duyệt ngày 18/10/2026: Q1 chạy ở máy chủ tạm `:5071` + DB tạm, Q2 không cập nhật `00-tien-do.md` / `CLAUDE.md`. Kết quả (kể cả các lượt bị nhiễu, chưa đo lại): `46-ket-qua-k6-trang-dat-san.md`. Nhánh `test/k6-availability-day`, tách từ `main` (`a9761b3`), nằm trong worktree `.claude/worktrees/k6-day`. Chưa merge, chưa push.
- **Phạm vi:** chỉ `k6/` + tài liệu kết quả. **Không đổi** `backend/`, `frontend/`, DB, Postman, `CLAUDE.md`.

## 1. Vì sao

k6 chạy đủ bộ lần cuối ngày 05/09/2026 (kế hoạch 11: 6 lần `load_test` / `spike_test`, hơn 180.000 request, 0 lỗi; p95 100 VU khi DB ấm = 121–164 ms). Vòng bảo mật (G6) chỉ chạy lại `smoke.js` (60/60). Từ 05/09 đã thêm những thứ nằm trên đường nóng nhưng k6 **chưa gọi**:

| Thêm sau 05/09 | Vì sao đáng đo |
|---|---|
| `GET /public/availability/day` (kế hoạch 29) | Đây là request mà `/dat-san` thật sự dùng. 6 câu SQL cố định mỗi lần, `no-store` nên không đệm được, mỗi tab mở trang tự gọi lại **30 giây một lần** và khi đổi ngày / chi nhánh. Spike test hiện vẫn nhắm `/public/availability` cũ |
| `GET /notifications` (kế hoạch 43) | Mỗi khách đăng nhập gọi **60 giây một lần** + khi lấy lại tiêu điểm + mỗi lần đổi trang |
| Header bảo mật, `no-store` (kế hoạch 35), kiểm tra token_version ở mỗi request có token (R4) | Đi qua **mọi** request — cần biết có làm chậm đường cũ không |
| Chặn đặt sân của khách (đếm trong giao dịch SERIALIZABLE), vòng quét 5 phút | Chỉ ảnh hưởng đường ghi; kiểm bằng 1 lượt `WRITE=1` |

Câu hỏi cần trả lời: **có hồi quy so với 05/09 không, và lưới ngày + thông báo chịu được bao nhiêu VU.**

## 2. Việc sẽ làm (chỉ trong `k6/`)

1. `lib/config.js`: thêm `loginAs(id, pw)` (`login()` giữ nguyên hành vi), biến `CUSTOMER_IDENTIFIER` / `CUSTOMER_PASSWORD` (mặc định khách seed `0903333333` / `Customer@123`, giống cách `Admin@123` đang là mặc định), và `branchDate(offset)` tính ngày theo **múi giờ chi nhánh (UTC+7)**. Lý do: `isoDate()` hiện lấy ngày UTC; trước 07:00 giờ Việt Nam nó trả "hôm qua" và API trả 400 `Ngày này đã qua` (gặp thật trên bản live lúc 05:37).
2. `smoke.js`: thêm `GET /public/availability/day` (kiểm có sân, có ô, `state` thuộc 4 giá trị, header `no-store`) và `GET /notifications?limit=20` bằng token khách. Vẫn 1 VU × 1 vòng.
3. `load_test.js`: **giữ nguyên bốn luồng cũ** (40/30/20/10) để số vẫn so được với kế hoạch 11, **cộng thêm hai luồng mới**:
   - `booking_page` (30% `VUS`): mở trang → `/public/branches` → lưới ngày hôm nay → đổi qua 1–2 ngày khác trong 14 ngày → nghỉ 1–3 s. Một VU nén thao tác của nhiều tab thật.
   - `customer_notify` (10% `VUS`): `GET /notifications?limit=20` (đôi khi `&unread=true`) bằng token khách, nghỉ 1–3 s.
   Mặc định cộng 40 VU trên 100 VU cũ. Thêm ngưỡng riêng theo tên request (`GET /public/availability/day`, `GET /notifications`).
4. `spike_test.js`: mỗi vòng thêm 2 lần lưới ngày (hôm nay + ngày ngẫu nhiên trong 14 ngày) bên cạnh các lời gọi cũ. Số spike không còn so từng request với lần #4 của kế hoạch 11, nhưng lưới ngày có tag riêng để đọc p95 riêng.
5. `k6/README.md`: ghi hai luồng mới, biến mới, và cảnh báo mới: **mỗi lần chạy giờ đăng nhập 2 lần** (admin + khách) trên hạn 10 lần / 15 phút / IP.
6. Ngưỡng mới đặt **sau khi đo** (DB ấm), theo đúng cách kế hoạch 11: quanh số đo ấm × ~5 lần biên. `http_req_failed < 1%` và `checks > 99%` giữ nguyên.

## 3. Cách đo (chạy thật, không chỉ đọc code)

Môi trường: backend `NODE_ENV=production` + MySQL 8 trên chính máy này như kế hoạch 11, nhưng **máy chủ tạm và DB tạm của riêng tôi** (xem câu hỏi 1): DB `bd_k6_46` tạo mới, `migrate` + `seed`, backend tạm cổng 5071 chạy mã từ `main` (đúng `a9761b3`, vì nhánh này chỉ đổi `k6/`). Không khởi động lại, không dồn tải vào `:5000`.

| # | Lượt | Mục đích |
|---|---|---|
| 1 | `smoke.js` bản mới | môi trường sống, hai endpoint mới đúng hình |
| 2 | `load_test.js` **bản cũ** (từ `main`), 1 lượt bỏ đi + 1 lượt đo, 100 VU | **hồi quy** so với p95 121–164 ms của 05/09 |
| 3 | `load_test.js` bản mới, 1 lượt bỏ đi + 2 lượt đo, 100 + 40 VU | số đo thật của lưới ngày + thông báo, kèm tác động lên bốn luồng cũ |
| 4 | `load_test.js` bản mới, `VUS=50` | điểm không bão hoà (kế hoạch 11 làm tương tự) |
| 5 | `spike_test.js` bản mới, 200 VU | lưới ngày lúc dồn tải mở bán |
| 6 | `load_test.js --env WRITE=1` | luồng ghi sau thay đổi đếm trong giao dịch SERIALIZABLE: `bookings_created` = `bookings_cleaned_up`, 0 sót (chỉ trên DB tạm) |

Phải kể ra vì sai số: backend, MySQL và k6 cùng một laptop (k6 tranh CPU với server) — số tuyệt đối nhỏ hơn máy chủ thật, giá trị nằm ở **so sánh trước / sau** trên cùng máy. Mọi lần đo đều có một lượt bỏ đi để làm ấm buffer pool InnoDB (bẫy đã ghi ở `k6/README.md`). Không chạy trình duyệt hay việc nặng khác trong lúc đo.

## 4. Báo cáo sẽ có

`46-ket-qua-k6-trang-dat-san.md`: bảng từng lượt (VU, p95 theo từng luồng và theo từng request mới, req/s, `http_req_failed`, threshold), so sánh với kế hoạch 11, kèm việc dọn (DB tạm, server tạm). **Nếu số đo lộ nút thắt** (ví dụ lưới ngày chậm khi nhiều VU) thì chỉ **báo cáo**, không sửa `backend/` trong nhánh này — sửa là một kế hoạch riêng, chờ duyệt.

## 5. Câu hỏi cho chủ dự án (chưa trả lời thì tôi chưa làm)

1. **Chạy ở đâu?** Gợi ý: **máy chủ tạm :5071 + DB tạm `bd_k6_46`** như mục 3 (không đụng `:5000` và DB dev của bạn; máy sẽ nóng và chậm trong khoảng 40 phút đo). Cách khác: chạy thẳng vào `:5000` + DB dev — số sát môi trường bạn đang dùng hơn nhưng 140–200 VU sẽ làm giật trang bạn đang mở, và lượt `WRITE=1` để lại booking đã huỷ trong DB dev.
2. **Sau khi xong có cập nhật `00-tien-do.md` / `CLAUDE.md` không?** Gợi ý: **không** (chỉ `k6/README.md` và file kết quả 46), đợi bạn nói.

## 6. Không làm

Không chạy k6 lên Render (gói free 0,1 CPU; kế hoạch 32 cũng loại trừ). Không đo tải SSE thật (giới hạn 40/300 kết nối đã kiểm ở G1). Không đo `POST /bookings` của **khách** ở quy mô lớn — giới hạn 20 lần / 10 phút / người trả 429 theo đúng thiết kế; luồng ghi của k6 dùng token nhân viên (được miễn). Không cắm k6 vào CI (làm riêng nếu bạn muốn). Thông báo dùng **một** token khách cho mọi VU nên không đo được hiệu ứng nhiều khách khác nhau trên cache — ghi rõ ở báo cáo.

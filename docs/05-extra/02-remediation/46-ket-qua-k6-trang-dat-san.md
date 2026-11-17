# Kết quả kế hoạch 46: k6 phủ lưới ngày của trang Đặt sân và thông báo khách

- **Ngày:** đo 18/10/2026, viết báo cáo 24/10/2026.
- **Trạng thái:** **đo xong cả hai nửa (lượt chạy lại 19/11/2026 ở mục 8) — chờ chủ dự án duyệt merge vào nhánh backup (không vào `main`).** Nhánh `test/k6-availability-day` (tách từ `main` `a9761b3`). Chưa merge, chưa push. Plan: `46-ke-hoach-k6-trang-dat-san.md`.
- **Kết luận ngắn:** (1) bản k6 cũ **không thấy hồi quy** so với 05/09; (2) hai luồng mới (lưới ngày `/dat-san`, chuông thông báo) chạy sạch ở 100 + 40 VU: lưới ngày p95 94–146 ms, thông báo p95 51–109 ms, 0 lỗi, 100% check; (3) **chưa có số sạch** cho điểm bão hoà (50 VU), spike 200 VU và luồng ghi — các lượt đó chạy lúc máy bị chương trình khác chiếm CPU, nên **không dùng được** (mục 5).
- **Phạm vi code:** chỉ `k6/`. Không đổi `backend/`, `frontend/`, DB, Postman, `CLAUDE.md`, `00-tien-do.md` (đúng câu trả lời Q2).

## 1. Đã đổi trong `k6/`

| File | Thay đổi |
|---|---|
| `lib/config.js` | `loginAs()` (`login()` giữ nguyên hành vi), `CUSTOMER_IDENTIFIER` / `CUSTOMER_PASSWORD` (khách seed), `branchDate()` + `dayGridUrl()` tính ngày theo **múi giờ chi nhánh UTC+7**, `customerHeaders()` (không có `X-Branch-Id`: token khách gửi header đó là 403), `checkDayGrid()` (200, `no-store`, có sân, mọi ô thuộc 4 trạng thái), `checkNotifications()` (200, `success`, có `items` + `unreadCount`) |
| `smoke.js` | thêm lưới ngày + `GET /notifications` bằng token khách; `setup()` đăng nhập 2 lần |
| `load_test.js` | bốn luồng cũ **giữ nguyên**; thêm `booking_page` (30% `VUS`) và `customer_notify` (10% `VUS`); ngưỡng riêng cho hai luồng mới và cho hai request mới (800 ms, mục 4.3) |
| `spike_test.js` | mỗi vòng thêm 2 lần lưới ngày; ngưỡng riêng cho lưới ngày (2 s — **chưa hiệu chỉnh**, vì không có lượt spike sạch) |
| `README.md` | hai luồng mới, biến mới, bẫy mới (2 lần đăng nhập mỗi lượt; "hôm nay" theo múi giờ chi nhánh), mục kết quả 18/10 |

Một lỗi thật suýt vào script: `isoDate()` cũ lấy ngày **UTC**; trước 07:00 giờ Việt Nam nó trả "hôm qua" và `GET /public/availability/day` trả 400 `Ngày này đã qua` (gặp trên bản live lúc 05:37). Vì thế lưới ngày dùng `branchDate()`.

## 2. Môi trường đo

| Mục | Giá trị |
|---|---|
| Máy | laptop Core i7-8550U (4 nhân / 8 luồng), 15,9 GB RAM, kế hoạch nguồn Balanced; **backend, MySQL và k6 chạy chung máy** |
| Phần mềm | Node v22.22.0, MySQL 9.5.0 (`innodb_buffer_pool_size` 128 MB, mặc định), k6 v2.0.0 |
| Backend | `NODE_ENV=production`, máy chủ **tạm** `:5071` chạy mã `main` `a9761b3` (chỉ đọc thư mục `backend/` của thư mục chính) |
| DB | **tạm** `bd_k6_46`: `migrate` đủ 44 file + `seed` + **4.200 booking** (9 sân hoạt động × 74 ngày từ −60 đến +13 × 16 khung giờ × ~40% có người đặt, hạt giống cố định) + 40 thông báo cho khách seed (20 chưa đọc) |
| Không đụng | `:5000`, DB dev `badminton_digital_management` |
| CPU nền trước khi đo | 14–20% (ứng dụng nền của máy; **không ghi CPU suốt A–D**) |

Lệch so với plan, nêu rõ: plan nói "migrate + seed", nhưng seed gốc có **0 booking** — lưới ngày truy vấn bảng rỗng sẽ cho số đo quá đẹp — nên tôi nạp thêm booking và thông báo vào DB tạm (không đụng DB nào khác).

## 3. Smoke

`smoke.js` bản mới: **66/66 check đạt, `http_req_failed` 0%**, 34 request (32 GET + 2 lần đăng nhập). So với 60 check của vòng bảo mật: thêm 3 check lưới ngày + 3 check thông báo.

## 4. Kết quả sạch (lượt A–D, 18/10/2026)

Mọi lượt: `http_req_failed` **0**, check **100%**, ngưỡng của chính script đều đạt (exit 0).

### 4.1 Bốn lượt

| Lượt | Giờ | Script | Tải | Request | Thông lượng | p95 chung | max |
|---|---|---|---|---|---|---|---|
| A | 23:07–23:12 | `load_test` **bản cũ** (từ `main`), bỏ đi để làm ấm | 100 VU | 45.655 | 151,6 req/s | 79 ms | 591 ms |
| B | 23:12–23:17 | `load_test` bản cũ, **lượt đo hồi quy** | 100 VU | 46.069 | 151,6 req/s | **75 ms** | 290 ms |
| C | 23:17–23:22 | `load_test` bản mới, làm ấm đường mới | 100 + 40 VU | 54.594 | 180,3 req/s | 73 ms | 683 ms |
| D | 23:22–23:27 | `load_test` bản mới, lượt đo | 100 + 40 VU | 53.515 | 176,8 req/s | **116 ms** | 1,20 s |

Máy chủ tạm được khởi động lại trước A, trước C và trước E (để xoá bộ đếm đăng nhập 10 lần / 15 phút nằm trong RAM).

### 4.2 p95 theo luồng và theo request mới

| Luồng / request | A | B | C | D |
|---|---|---|---|---|
| `public_browse` | 78 | 75 | 69 | 108 |
| `staff_courts` | 69 | 67 | 67 | 109 |
| `booking_ops` | 87 | 81 | 83 | 128 |
| `reports` | 108 | 100 | 95 | 162 |
| `booking_page` (mới) | — | — | 75 | 132 |
| `customer_notify` (mới) | — | — | 51 | 109 |
| **`GET /public/availability/day`** | — | — | **94** (trung bình 27, max 527) | **146** (trung bình 43, max 1.040) |
| **`GET /notifications`** | — | — | **51** (trung bình 16, max 331) | **109** (trung bình 28, max 617) |

(đơn vị ms)

Cách đọc:
- **Hồi quy:** bản cũ ở 100 VU cho p95 75–79 ms, so với 121–164 ms ngày 05/09. **Không thấy hồi quy.** Hai lần đo không cùng điều kiện (máy, phiên bản MySQL, DB giờ có 4.200 booking thay vì ~40), nên đây là "không thấy xấu đi", không phải "nhanh hơn".
- **Luồng mới có kéo luồng cũ chậm đi không?** Lượt C: không (bốn luồng cũ giống lượt B trong sai số). Lượt D: **mọi** luồng chậm hơn C khoảng 55–70%, kể cả luồng cũ, nên tôi không quy cho luồng mới; đó là mức nhiễu giữa hai lượt cùng cấu hình. Bài học: **đừng đọc chênh lệch dưới ~50% giữa hai lượt đơn lẻ.**
- **Thông lượng** (~150–180 req/s) do kịch bản quyết định (VU nghỉ 1–3 s giữa các vòng), không phải trần của hệ thống.

### 4.3 Ngưỡng đã chốt

Theo cách của kế hoạch 11 (số đo ấm lớn nhất × ~5 lần biên): `booking_page`, `customer_notify`, `GET /public/availability/day` và `GET /notifications` đều **p95 < 800 ms** trong `load_test.js`. Số đo lớn nhất là 146 ms (× 5 ≈ 730 → 800). **Hạn chế:** chỉ có hai lượt sạch (C, D), và chưa chạy lại với đúng ngưỡng mới này. Ngưỡng spike của lưới ngày (2 s) chưa hiệu chỉnh.

## 5. Lượt bị nhiễu — KHÔNG dùng

Sau lượt D, bốn lượt còn lại cho số xấu hơn nhiều dù tải **nhẹ hơn**. Ghi ở đây để không ai trích nhầm:

| Lượt | Giờ | Kịch bản | Request | Thông lượng | p95 | max | Lỗi |
|---|---|---|---|---|---|---|---|
| D2 | 23:27–23:33 | bản mới, 100 + 40 VU (cùng cấu hình D) | 20.693 | 65,1 req/s | 5,57 s | 27,4 s | 0 |
| E | 23:33–23:38 | bản mới, `VUS=50` | 14.109 | 45,5 req/s | 1,20 s | 60 s | 2 (0,01%) |
| F | 23:38–23:40 | spike 200 VU | 5.465 | 44,9 req/s | 11,9 s | 57,4 s | 62 (1,13%) |
| G | 23:40–23:45 | `WRITE=1`, 100 + 40 VU | 11.908 | 39,1 req/s | 3,47 s | 63,3 s | 21 (0,18%) |

**Vì sao tôi coi là nhiễu, không phải điểm bão hoà:**
- E chỉ có **50** VU nhưng chậm hơn hẳn C và D ở **140** VU (45 so với 177–180 req/s; p95 1,2 s so với 73–116 ms). Với một môi trường sạch, nửa tải không thể tệ hơn tải đầy.
- Cùng một cấu hình, D (23:22) cho p95 116 ms, D2 (23:27) cho 5,57 s; trung vị D2 vẫn là 12 ms nhưng đuôi dài — kiểu bị "chặn từng đợt", không phải chậm đều.
- **Chương trình ngoài chiếm CPU:** tiến trình game `PlayTogether` bắt đầu **23:33:10** (đúng lúc D2 kết thúc, E bắt đầu), Edge mới mở lúc 23:30:54. Lấy mẫu 6 giây lúc 23:43: CPU tổng **100%**; trong 6 giây `PlayTogether` dùng 11,5 giây-CPU (~1,9 nhân), Edge 6,6 (~1,1 nhân), `node` của máy chủ tạm 5,2 (~0,9 nhân), `k6` 0,7. Máy chỉ có 4 nhân vật lý, nên k6 và máy chủ bị tranh CPU.
- MySQL không phải nút thắt: `Slow_queries` 0, `Innodb_buffer_pool_reads` 1.690 trên 113 triệu yêu cầu đọc, chờ khoá hàng chỉ 12 lần từ lúc MySQL khởi động.
- Máy chủ tạm đã được khởi động lại trước E mà E vẫn tệ, nên không phải do Node chạy lâu.

Mức chắc chắn: **E, F, G** nằm sau lúc game mở — chắc. **D2** bắt đầu trước đó 5 phút và lúc Edge mở trong khi nó đang chạy; nguyên nhân của riêng D2 **không chắc**. Bằng chứng cho cả bốn lượt là gián tiếp; cách xác nhận duy nhất là chạy lại khi máy yên.

Một điều vẫn dùng được từ lượt G: 228 booking được tạo, 225 huỷ xong; DB tạm còn 2 dòng chưa ở trạng thái huỷ (lệnh huỷ bị quá thời gian ở phía k6 dưới tải nghẽn). Đây **không** phải bằng chứng về lỗi của luồng ghi.

**Lần chạy lại 24/10 chưa thực hiện được:** lúc 15:13 `LDPlayer` (`dnplayer` + `Ld9BoxHeadless`, mở 14:56) chiếm ~2,3 nhân, CPU tổng 67–100%. Chủ dự án quyết định để sau.

## 6. Còn thiếu

| Chưa có | Cần gì |
|---|---|
| Điểm bão hoà (`VUS=50` và các mức khác) | máy yên, ~5 phút/lượt |
| Spike 200 VU có lưới ngày | máy yên, ~2 phút; sau đó hiệu chỉnh ngưỡng spike |
| Luồng ghi (`WRITE=1`) sau thay đổi đếm trong giao dịch SERIALIZABLE: `bookings_created` = `bookings_cleaned_up`, 0 dòng sót | máy yên, ~5 phút |
| Lượt đo thứ hai cho bản mới (D2 hợp lệ) | máy yên, ~5 phút |
| Chạy xác nhận với ngưỡng 800 ms | trùng lượt trên |

Chạy lại bốn lượt này: trong worktree `k6-day`, `bash .k6-out/rerun.sh` (~22 phút). Kịch bản này ghi CPU tổng và ba tiến trình ngoài k6/node/MySQL dùng nhiều nhất mỗi 5 giây vào `.k6-out/cpu.log` — dùng nó để **chứng minh máy yên** trước khi tin con số. `.k6-out/` nằm ngoài git (chỉ có trong worktree).

## 7. Điều cần biết

- **Tệp thô A–G đã mất:** thư mục scratchpad của phiên bị dọn trước khi tôi chép ra (cùng các script chạy lúc đó). Số trong báo cáo này chép từ kết quả k6 in ra lúc đo ngày 18/10. Script chạy lại đã được viết lại trong `.k6-out/`; lần này kết quả ghi ngay trong worktree.
- DB tạm đã được **nạp lại ngày 24/10** (xoá booking cũ kể cả 228 dòng của G, nạp 4.200 dòng mới theo "hôm nay") để cửa sổ 14 ngày của lưới ngày đầy như lúc đo A–D.
- Hạn chế của mô hình: một VU nén thao tác của nhiều tab; một token khách dùng chung nên không đo hiệu ứng nhiều khách khác nhau lên cache; backend và k6 cùng máy; chưa đo SSE.
- **Môi trường tạm đang giữ nguyên** (chờ lời chủ dự án): máy chủ `:5071` (PID 20016 lúc viết), DB `bd_k6_46`, worktree `.claude/worktrees/k6-day`.
- Khi push: chỉ `k6/` và tài liệu; không migration, không đổi API.

## 8. Chạy lại 19/11/2026 trên máy yên (thay thế các lượt nhiễu ở mục 5)

Chạy bằng `.k6-out/rerun.sh` (D2r, Er, Fr, Gr), máy chủ tạm `:5071` + DB tạm `bd_k6_46`, khởi động lại trước D2r và trước Gr. Lệch so với lần đo 18/10: máy chủ tạm đọc code từ thư mục `backend/` của checkout chính đang ở nhánh `chore/giai-doan-a-don-nen` (đã có thay đổi giai đoạn A: lint và sửa test, không đổi hành vi) thay vì `main` `a9761b3`.

**Máy có yên không (cpu.log, 174 mẫu mỗi 5 s, 05:33–05:51):** CPU tổng trung bình **46%**, đỉnh 89%, chỉ **2/174** mẫu ≥ 80%; tiến trình ngoài k6/node/MySQL dùng nhiều nhất là `msedge` (~1,2–1,6 nhân) và `Discord`; **không có** `PlayTogether`, `dnplayer`, `Ld9BoxHeadless`. Yên hơn hẳn lượt nhiễu (CPU 100%), nhưng **không trống hoàn toàn**: Edge vẫn chiếm ~1,3 nhân.

| Lượt | Giờ | Kịch bản | Request | Thông lượng | p95 chung | max | Lỗi | Check |
|---|---|---|---|---|---|---|---|---|
| D2r | 05:33–05:38 | bản mới, 100 + 40 VU | 44.318 | 145,0 req/s | 395 ms | 1,70 s | 0 | 100% |
| Er | 05:38–05:43 | bản mới, `VUS=50` | 27.737 | 91,7 req/s | 40 ms | 297 ms | 0 | 100% |
| Fr | 05:43–05:45 | spike 200 VU | 23.320 | 193,8 req/s | 1,07 s | 1,48 s | 0 | 100% |
| Gr | 05:46–05:51 | `WRITE=1`, 100 + 40 VU | 46.307 | 152,4 req/s | 378 ms | 2,44 s | 0 | 100% |

p95 theo request mới (ms): `GET /public/availability/day` D2r **501**, Er **52**, Fr **1.110**, Gr **434**; `GET /notifications` D2r **301**, Er **28**, Gr **253**.

**Kết luận:**
1. **Cả bốn lượt: 0 lỗi, 100% check, mọi ngưỡng của script đều đạt** (kể cả ngưỡng 800 ms cho hai request mới và hai luồng mới, và ngưỡng spike 2 s).
2. **Luồng ghi (Gr):** `bookings_created` 909 = `bookings_cleaned_up` 909, 0 lỗi — khớp mong đợi sau thay đổi đếm trong giao dịch SERIALIZABLE. (Đây là hai bộ đếm của k6; tôi không truy vấn lại DB để đếm dòng sót.)
3. **Điểm gập:** ở 50 VU mọi thứ p95 ≤ 52 ms, ở 100 + 40 VU p95 chung 395 ms, ở 200 VU spike 1,07 s — độ trễ tăng mạnh khi tải tăng, trong khi thông lượng không tăng tương ứng (145 req/s ở D2r so với 92 ở Er). Phù hợp với việc một tiến trình Node đơn trên máy 4 nhân dùng chung với k6, MySQL, Edge; **chưa được xác nhận** bằng đo riêng từng tiến trình.
4. **D2r (p95 395 ms) chậm hơn 3–5 lần so với lượt C/D ngày 18/10 (73 và 116 ms) ở cùng cấu hình**, dù đều đạt ngưỡng. Nguyên nhân chưa rõ: máy khác lúc đó, Edge đang chạy, MySQL/Node khác trạng thái. Theo bài học mục 4.2, chênh dưới ~50% giữa hai lượt đơn lẻ là nhiễu, nhưng 3–5 lần thì không còn là nhiễu thường. **Cần biết:** số chắc chắn duy nhất là "đạt ngưỡng 800 ms trên máy này"; không dùng 395 ms hay 116 ms làm số tuyệt đối.
5. **Ngưỡng spike 2 s của lưới ngày được giữ nguyên:** spike sạch cho p95 1,11 s (biên ~1,8 lần). Muốn siết hơn cần thêm lượt đo.

**Còn hạn chế:** mỗi cấu hình chỉ một lượt sạch; backend và k6 cùng máy; chưa đo SSE.

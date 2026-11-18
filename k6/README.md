# k6 — Load testing

Kịch bản kiểm thử chịu tải cho Badminton Digital Management API.

Cài k6: <https://grafana.com/docs/k6/latest/set-up/install-k6/> (Windows: `winget install k6`).

## Chạy

Backend phải đang chạy trước (`npm --prefix backend run dev`, hoặc `cd docker && docker compose up`).

```bash
k6 run k6/smoke.js        # ~2 giây  — kiểm tra môi trường, quét mọi nhóm endpoint đọc
k6 run k6/load_test.js    # ~5 phút  — 100 VU, tải trộn theo hành vi thật
k6 run k6/spike_test.js   # ~2 phút  — 200 VU dội đột ngột vào nhóm /public
```

Đổi mục tiêu / mức tải mà không sửa file:

```bash
k6 run --env BASE_URL=https://staging.example.com/api/v1 k6/load_test.js
k6 run --env VUS=50 k6/load_test.js          # hạ mức tải đỉnh (mặc định 100)
k6 run --env BRANCH_ID=2 k6/load_test.js     # đo trên chi nhánh khác
k6 run --env WRITE=1 k6/load_test.js         # bật thêm luồng GHI (xem bên dưới)
```

| Biến `--env` | Mặc định | Ý nghĩa |
|---|---|---|
| `BASE_URL` | `http://localhost:5000/api/v1` | Gốc API |
| `BRANCH_ID` | `1` | Giá trị header `X-Branch-Id` |
| `IDENTIFIER` / `PASSWORD` | `0901111111` / `Admin@123` | Tài khoản đăng nhập (theo seeder) |
| `CUSTOMER_IDENTIFIER` / `CUSTOMER_PASSWORD` | `0903333333` / `Customer@123` | Tài khoản **khách** cho luồng thông báo (khách seed) |
| `BRANCH_TZ_OFFSET_HOURS` | `7` | Lệch múi giờ chi nhánh so với UTC — để tính "hôm nay" của lưới ngày |
| `COURT_IDS` | `1,2,3,4` | Danh sách sân dùng để random hoá request |
| `VUS` | `100` | Mức tải đỉnh của `load_test.js`: chia 40/30/20/10 cho 4 luồng cũ, **cộng thêm** 30% cho `booking_page` và 10% cho `customer_notify` |
| `WRITE` | *(tắt)* | `1` = bật luồng đặt sân + huỷ trong `load_test.js` |

## Ba kịch bản

### `smoke.js`
1 VU, 1 vòng, gọi qua **32 request đọc** thuộc mọi nhóm route (kể cả lưới ngày `/public/availability/day`
và `GET /notifications` của khách; `setup()` đăng nhập 2 lần: quản trị + khách). Không đo hiệu năng — chỉ xác minh
môi trường còn sống và mọi nhóm còn trả đúng envelope `{success, data, message, errors}` trước khi
chạy load thật. Ngưỡng: `checks == 100%`, `http_req_failed == 0`. Đủ nhẹ để cắm vào CI.

### `load_test.js`
100 VU trong ~5 phút, chia thành 4 scenario riêng để đọc được p95 của **từng luồng** thay vì một
con số trung bình vô nghĩa. Từ kế hoạch 46 có thêm 2 scenario chạy **cộng thêm** (mặc định +40 VU):

| Scenario | VU | Mô phỏng |
|---|---|---|
| `public_browse` | 40 | Khách vãng lai duyệt catalog + dò khung giờ trống (không đăng nhập) |
| `staff_courts` | 30 | Nhân viên mở màn hình sơ đồ sân, poll trạng thái |
| `booking_ops` | 20 | Nhân viên tra cứu lịch đặt + kiểm tra khung giờ |
| `reports` | 10 | Quản lý xem dashboard và báo cáo |
| `booking_page` | 30 | *(kế hoạch 46)* Khách mở `/dat-san`: `/public/branches`, lưới ngày hôm nay, rồi 1–2 ngày khác trong 14 ngày |
| `customer_notify` | 10 | *(kế hoạch 46)* Khách đăng nhập hỏi chuông: `GET /notifications?limit=20` (20% có `unread=true`) |

Bốn luồng đầu giữ nguyên để số vẫn so được với lần đo 05/09/2026. Một VU nén thao tác của nhiều tab thật
(tab thật gọi lưới ngày 30 giây một lần, thông báo 60 giây một lần), nên 1 VU ≈ hàng chục tab đang mở.
Thông báo dùng **một** token khách cho mọi VU: đo được đường truy vấn + middleware, không đo được hiệu ứng
nhiều khách khác nhau lên cache.

Hình dạng tải: lên nửa tải 1 phút → lên đủ tải 1 phút → giữ 2 phút → hạ 1 phút.

**Mặc định chỉ ĐỌC.** Bắn 100 VU vào `POST /bookings` sẽ đẻ rác vào CSDL và làm lệch số liệu báo
cáo. Luồng ghi bật riêng bằng `--env WRITE=1`: 5 VU đặt sân ở ngày cách hiện tại 200+ ngày rồi
**huỷ ngay trong cùng vòng lặp**, và cố tình không gửi `customerName`/`customerPhone` vì gửi vào là
service tự tạo thêm bản ghi `Customer`. Hai counter `bookings_created` / `bookings_cleaned_up`
trong bảng kết quả phải bằng nhau — lệch nghĩa là có booking chưa được dọn.

> Lưu ý: "dọn" ở đây là **huỷ** (`status = cancelled`), đúng ngữ nghĩa của API. Dòng vẫn nằm trong
> bảng `bookings`. Muốn xoá hẳn thì phải xoá tay bằng SQL.

### `spike_test.js`
0 → 200 VU trong 30 giây, giữ 1 phút, rồi rút về 0. Mô phỏng đúng tình huống dồn tải có thật: mở
bán khung giờ đẹp cuối tuần hoặc tung mã giảm giá, hàng trăm người cùng mở trang đặt sân trong vài
chục giây. Mỗi vòng gọi `/public/courts`, 2 lần dò khung giờ cũ và **2 lần lưới ngày**
(`/public/availability/day`, hôm nay + một ngày ngẫu nhiên trong 14 ngày) — lưới ngày có tag riêng để đọc
p95 riêng. Chỉ nhắm nhóm `/public` vì đó là mặt tiền hứng đợt dồn đó. Mục tiêu không phải "vẫn
nhanh" mà là **không sập, không đổ lỗi hàng loạt**, nên ngưỡng nới hơn `load_test.js`.

## Ba cái bẫy đã xử lý sẵn

**1. Rate limit ở `/auth/login` — 10 request / 15 phút / IP.**
Nếu để mỗi VU tự đăng nhập thì từ VU thứ 11 trở đi sẽ ăn 429 và toàn bộ số liệu thành rác. Vì vậy
token được lấy **một lần duy nhất** trong `setup()` rồi chia sẻ cho mọi VU. Hệ quả: access token
sống 15 phút nên mọi kịch bản giữ dưới ~10 phút, không cần xử lý refresh giữa chừng.
Nếu vẫn gặp 429 (do chạy lại nhiều lần liên tiếp): khởi động lại backend — limiter lưu trong RAM.
**Từ kế hoạch 46, `smoke.js` và `load_test.js` đăng nhập 2 lần mỗi lần chạy** (quản trị + khách), nên một
cửa sổ 15 phút chỉ đủ 5 lần chạy liên tiếp.

**2. Buffer pool của MySQL còn lạnh làm số đo sai gấp mấy lần.**
Lần chạy đầu sau khi khởi động CSDL, mọi truy vấn phải đọc từ đĩa. Đo được p95 **1.14s** ở lần
chạy thứ hai và **164ms** ở lần thứ năm với **cùng 100 VU**. Luôn chạy một lượt bỏ đi để làm ấm
CSDL rồi mới lấy số, nếu không sẽ kết luận sai là "API chậm".

**3. "Hôm nay" của lưới ngày là ngày theo múi giờ CHI NHÁNH, không phải UTC.**
`GET /public/availability/day` chỉ nhận từ hôm nay đến hôm nay + 13 theo lịch chi nhánh (Asia/Ho_Chi_Minh, UTC+7).
`isoDate()` lấy ngày UTC nên trước 07:00 sáng giờ Việt Nam nó trả "hôm qua" → API trả 400. Kịch bản mới dùng
`branchDate()` / `dayGridUrl()` trong `lib/config.js`; đừng dựng ngày cho lưới ngày bằng `isoDate()`.

## Kết quả đo thật — 05/09/2026

Backend (`NODE_ENV=production`, pool 20) + MySQL 8 cùng chạy trên một máy Windows 11.

| Lần | Kịch bản | Tải | p95 | Thông lượng | Lỗi |
|---|---|---|---|---|---|
| #1 | `load_test` | 100 VU, DB vừa khởi động | 677 ms | 115 req/s | 0 |
| #2 | `load_test` | 100 VU | 1.14 s | 95 req/s | 0 |
| #3 | `load_test` | 50 VU | **31 ms** | — | 0 |
| #4 | `spike_test` | 200 VU (chỉ `/public`) | 731 ms | 276 req/s | 0 |
| #5 | `load_test` | 100 VU, DB đã ấm | **164 ms** | 147 req/s | 0 |

**Đọc kết quả:** qua 5 lần chạy với tổng hơn 180.000 request, `http_req_failed` luôn bằng **0** và
tỉ lệ check đúng luôn **100%** — kể cả ở 200 VU. Độ trễ dao động mạnh giữa các lần chạy là do cache
CSDL, không phải do bão hoà. Ngưỡng trong `load_test.js` đặt quanh mức đo ấm (#5) nhân khoảng 5 lần
biên: đủ chặt để bắt hồi quy thật, đủ rộng để không đỏ vì nhiễu máy.

## Kết quả đo — 18/10/2026 (kế hoạch 46)

Backend `NODE_ENV=production` + MySQL 9.5 (buffer pool 128 MB) + k6 v2.0.0 chạy chung một laptop (Core i7-8550U, 4 nhân / 8 luồng),
DB tạm có 4.200 booking. Bản đầy đủ, kèm các lượt bị nhiễu, ở `docs/05-extra/02-remediation/46-ket-qua-k6-trang-dat-san.md`.

| Lượt | Kịch bản | Tải | p95 | Thông lượng | Lỗi |
|---|---|---|---|---|---|
| A | `load_test` bản cũ (bỏ đi, làm ấm) | 100 VU | 79 ms | 152 req/s | 0 |
| B | `load_test` bản cũ | 100 VU | **75 ms** | 152 req/s | 0 |
| C | `load_test` bản mới (làm ấm) | 100 + 40 VU | 73 ms | 180 req/s | 0 |
| D | `load_test` bản mới | 100 + 40 VU | **116 ms** | 177 req/s | 0 |

Hai luồng mới ở 100 + 40 VU (lượt C / D): `GET /public/availability/day` p95 **94 / 146 ms**, `GET /notifications` p95 **51 / 109 ms**.
Không thấy hồi quy ở bản cũ so với 05/09 (p95 121–164 ms; máy và dữ liệu không hoàn toàn giống nhau). p95 của hai lượt cùng cấu hình (C, D) chênh nhau tới ~60%, nên đừng đọc khác biệt nhỏ giữa hai lượt đơn lẻ.

**Chưa có số sạch** cho điểm bão hoà (50 VU), spike 200 VU với lưới ngày và luồng ghi sau thay đổi giao dịch SERIALIZABLE: các lượt đó
chạy lúc máy bị chương trình khác chiếm CPU nên p95 vọt lên 1–12 giây dù tải nhẹ hơn lượt C. **Bẫy: máy đo phải yên** — một game hoặc
giả lập Android chiếm 2 nhân là đủ làm hỏng mọi con số. Trước khi tin một lượt đo, hãy xem CPU tổng và tiến trình ngoài k6 / node /
MySQL đang dùng bao nhiêu (cách làm ở báo cáo 46).
Ngưỡng của hai luồng mới (800 ms) đặt theo hai lượt sạch C, D và chưa được chạy xác nhận lại.

# Deployment Guide
## Dự án: Badminton Digital Management – Hệ thống quản lý sân cầu lông

**Phiên bản:** 2.1
**Ngày:** 18/10/2026 (từ v2.0 ngày 25/09/2026 — viết lại theo nhóm sửa 4/6, `docs/05-extra/02-remediation/16-ke-hoach-ha-tang-deploy.md`; lịch sử ở mục 11)
**Tài liệu tham chiếu:** `Architecture.md`, `TestPlan.md`, `DatabaseDesign.md`, `README.md` (gốc repo)

---

## 1. Mục tiêu tài liệu
Hướng dẫn triển khai Badminton Digital Management theo hai đường:

| Đường | Dùng cho | Thành phần |
|---|---|---|
| **A. Render + Aiven** (khuyên dùng) | Bản demo công khai cho portfolio, miễn phí, không cần thẻ | 1 web service Render (`docker/app.Dockerfile`: backend phục vụ luôn frontend) + MySQL free của Aiven + GitHub Actions reset dữ liệu mỗi đêm |
| **B. docker compose** | Chạy cả hệ thống trên một máy (dev, test, hoặc tự host trên VPS) | MySQL + backend + nginx (`docker/docker-compose.yml`) |

---

## 2. Yêu cầu hệ thống
- Node.js ≥ 22 (`engines` trong cả hai `package.json`; Node 18 đã hết hỗ trợ)
- MySQL ≥ 8.0
- Docker + Docker Compose v2 (đường B, hoặc để test image trước khi đẩy lên Render)
- Tài khoản GitHub (repo + Actions), Render và Aiven cho đường A

---

## 3. Biến môi trường

### 3.1 Backend
Nguồn tham chiếu chính thức là `backend/.env.example` — đọc comment trong file đó. Các biến quan trọng khi deploy:

| Biến | Ý nghĩa |
|---|---|
| `NODE_ENV` | Image Docker luôn đặt `production`, không phụ thuộc `.env` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Kết nối MySQL |
| `DB_SSL`, `DB_SSL_CA` | TLS tới MySQL — bắt buộc với Aiven. CA là PEM hoặc base64 của PEM; luôn kiểm chứng chứng chỉ |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Hai chuỗi ngẫu nhiên khác nhau, ≥ 32 ký tự; server từ chối khởi động nếu sai |
| `TRUST_PROXY_HOPS` | Số reverse proxy trước Express. Mặc định 0; compose đặt 1 (nginx), `render.yaml` đặt 3 (Cloudflare → lớp vào của Render → load balancer nội bộ). Sai thì rate limit đăng nhập đếm sai người |
| `CORS_ORIGIN` | Chỉ cần khi frontend ở origin khác. Cả hai đường ở đây đều cùng origin → để trống (production khi đó không cho origin nào khác) |
| `FRONTEND_URL` | Dựng link đặt lại mật khẩu; trên Render tự lấy `RENDER_EXTERNAL_URL` |
| `MAIL_*` | SMTP cho "Quên mật khẩu" (bỏ trống thì tính năng này không gửi được mail) |
| `LOG_LEVEL` | Mức log của backend (`debug`/`info`/`warn`/`error`; mặc định `info`) — xem mục 9 |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `VITE_SENTRY_DSN`, `CSP_CONNECT_EXTRA` | Báo lỗi lên Sentry — tắt khi để trống; frontend bật thì phải mở CSP, xem mục 9 |
| `PAYMENT_*` | Chuyển khoản chỉ bật khi đủ cả 4 biến — xem mục 10 |
| `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL` (`VNPAY_URL` tuỳ chọn) | Thanh toán qua cổng VNPay cho đơn hàng online; bật khi đủ ba biến đầu, `VNPAY_URL` mặc định là cổng sandbox. Phải khai thêm **IPN URL** `<domain backend>/api/v1/payments/vnpay/ipn` ở trang quản trị VNPay (địa chỉ công khai — `localhost` không nhận được IPN). Đơn chỉ chuyển sang đã trả khi IPN tới; trang quay về `/thanh-toan/vnpay` chỉ hiển thị |
| `ENABLE_API_DOCS` | Trang Swagger `/api-docs` phơi toàn bộ bề mặt API nên **tắt mặc định ở production**; đặt `true` mới bật (dev và test luôn bật) |
| `FRONTEND_DIST_DIR` | Khi đặt, backend phục vụ luôn bản build frontend (cùng origin). Image Render (`docker/app.Dockerfile`) đặt sẵn; đường B dùng nginx nên không cần |
| `GIT_COMMIT` / `RENDER_GIT_COMMIT` | Mã commit hiển thị ở `/health` (xem mục 9). Render tự đặt; nơi khác truyền `GIT_COMMIT` |
| `DB_NAME_TEST` | Chỉ cho `npm run test:security` (tầng bảo mật cần DB): tên một DB đã migrate và seed, **bắt buộc có chữ "test"** để không chạy nhầm lên DB thật |
| `DEMO_MODE` | `true` ở bản demo công khai: các tài khoản in trên trang đăng nhập không đổi được mật khẩu/SĐT, không bị xoá |
| `ALLOW_DEMO_SEED`, `DEMO_ADMIN_PASSWORD` | Chỉ cho lúc seed dữ liệu demo ở production (script reset). Admin của bản demo dùng mật khẩu bí mật này, không dùng `Admin@123` công khai trong repo |

### 3.1b Thi đấu (competition-service) — tuỳ chọn
Tính năng thi đấu (chấm trình, BXH, giải đấu, giao lưu) là một service riêng, **tắt mặc định**. Backend chỉ bật cổng nối `/api/v1/competition/*` khi đặt **đủ** 5 biến `COMPETITION_SERVICE_URL`, `COMPETITION_KEY_ID`, `COMPETITION_SIGNING_KEY` (khoá ES256, PEM), `COMPETITION_EVENT_SECRET`, `COMPETITION_WEBHOOK_SECRET` (hai secret ≥ 32 ký tự, khác nhau). Để trống cả năm = tắt (cổng trả 503 `COMPETITION_DISABLED`); đặt thiếu / sai thì server **từ chối khởi động**. Sinh bộ khoá: `cd backend && npm run competition:keys -- --service-url <url service> --backend-url <url backend>` → file `backend/.keys/competition.env` (không in khoá bí mật ra màn hình) gồm khối 1 cho `backend/.env` và khối 2 (`TRUSTED_ISSUERS`, `INBOUND_SOURCES`, `WEBHOOK_TARGETS`) cho `services/competition-service/.env`; chép xong thì **xoá file**. Service có DB riêng (`DB_*` của nó, mặc định `competition_service`). Đường A (Render) không dùng cách này — xem 4.3b.

### 3.1c Trợ lý ảo (assistant-service) — tuỳ chọn, kế hoạch 77
Trợ lý ảo là service riêng `services/assistant-service`, **tắt mặc định**, chỉ đọc. Nhân viên có **trợ lý vận hành** (số liệu, tồn kho, lịch đặt, hướng dẫn nghiệp vụ). Khách đã đăng nhập có **trợ lý thi đấu** (giải, buổi giao lưu, đăng ký và điểm trình của chính mình, luật thi đấu): nút chỉ hiện khi dịch vụ thi đấu đang bật, và ẩn ở `/dat-san`.
- **Backend:** đặt `ASSISTANT_SERVICE_URL` (vd `http://127.0.0.1:5110`) + `ASSISTANT_SHARED_SECRET` (≥ 32 ký tự). Không đặt gì = tắt (`/api/v1/assistant/chat` trả 503 `ASSISTANT_DISABLED`, nút "Trợ lý" không hiện). Đặt thiếu / sai thì **chỉ tắt trợ lý và ghi một dòng cảnh báo** — server vẫn khởi động (khác thi đấu, vì trợ lý không giữ dữ liệu nghiệp vụ).
- **Service** (`services/assistant-service/.env`, xem `.env.example`): `AI_PROVIDER` (`gemini` mặc định), `AI_API_KEY` (bạn tự tạo trên Google AI Studio), `AI_MODEL` (model có trong gói free và gọi công cụ được), `ASSISTANT_SHARED_SECRET` (cùng giá trị với backend), `APP_BASE_URL` (địa chỉ backend), `DB_*` (DB riêng, mặc định `assistant_service`, **chỉ bộ đếm lượt** — không lưu hội thoại). `npm run migrate` rồi `npm start`.
- **Dữ liệu gửi ra ngoài:** gói free của Gemini cho Google dùng và có người đọc nội dung. Trợ lý chỉ gửi kết quả đã rút gọn (tên sân, giờ, trạng thái, số tiền, tên món — **không** tên / số điện thoại / email khách). Bản chạy với dữ liệu khách thật phải dùng gói trả phí hoặc nhà cung cấp không dùng dữ liệu để huấn luyện (đổi bằng `AI_PROVIDER`).
- **Giới hạn:** 20 tin / 10 phút / tài khoản (gateway), `ASSISTANT_USER_DAILY_LIMIT` tin / ngày / người, `ASSISTANT_DAILY_REQUEST_LIMIT` lần gọi model / ngày cho cả trợ lý — đặt **thấp hơn** giới hạn ngày của gói free.
- Kiểm câu trả lời với model thật: `EVAL_BASE_URL=http://127.0.0.1:<cổng> npm run eval` trong thư mục service (chỉ chạy được với server trên máy).

### 3.2 Frontend (lúc build)
- `VITE_SHOW_DEMO_ACCOUNTS=true` — hiện khối "Tài khoản thử nghiệm" trên trang đăng nhập (không bao giờ có admin). Build thường không chứa chuỗi mật khẩu demo nào.
- Không cần `VITE_API_BASE_URL`: bỏ trống thì frontend gọi `/api/v1` cùng origin — đúng cho cả hai đường.

### 3.3 `docker/.env` (đường B)
Chép từ `docker/.env.example`: `DB_PASSWORD`, `DB_ROOT_PASSWORD`, `DEMO_MODE`, `VITE_SHOW_DEMO_ACCOUNTS`, cổng host. Compose dừng ngay với thông báo rõ nếu thiếu mật khẩu.

> **Lưu ý bảo mật:** Không commit file `.env` thật. Repo này công khai trên GitHub.

---

## 4. Đường A — bản demo công khai trên Render + Aiven

### 4.1 Aiven — MySQL
1. Đăng ký [aiven.io](https://aiven.io) (không cần thẻ) → **Create service** → **MySQL** → gói **Free**. Chọn khu vực gần Singapore nếu có.
2. Trang service → **Connection information**: ghi lại `Host`, `Port`, `User` (thường `avnadmin`), `Password`, `Database name` (thường `defaultdb`).
3. Tải **CA certificate** (file `ca.pem`). Để dán vào ô biến môi trường một dòng, đổi sang base64:
   ```bash
   base64 -w0 ca.pem
   ```
4. **Chỉ khi muốn bản demo có tính năng thi đấu:** tạo **database thứ hai** trong cùng service (console → service MySQL → tab **Databases** → **Create database**, vd `competition_service`; hoặc `CREATE DATABASE competition_service CHARACTER SET utf8mb4;` bằng tài khoản `avnadmin`). Dùng chung host, user, mật khẩu và CA với DB chính. Chưa kiểm được trên gói free (cần tài khoản Aiven): nếu Aiven không cho tạo database thứ hai thì bỏ qua — bản demo vẫn chạy bình thường, chỉ không có thi đấu.
5. Làm luôn bước 4.2 ngay sau khi tạo: Aiven có thể tắt dịch vụ free không được dùng trong vài giờ đầu.

### 4.2 GitHub — secrets và seed lần đầu
1. Repo → **Settings → Secrets and variables → Actions → New repository secret**, tạo: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL_CA` (chuỗi base64 ở 4.1), `DEMO_ADMIN_PASSWORD` (≥ 12 ký tự, chỉ bạn biết — đây là mật khẩu admin của bản demo). Có thi đấu thì thêm `COMPETITION_DB_NAME` (tên database thứ hai ở 4.1); thiếu secret này thì job bỏ qua DB thi đấu.
2. Tab **Actions → Demo reset → Run workflow**. Job xoá mọi bảng → chạy 44 migration → 7 seeder (đo thử trên MySQL bật TLS: ~30–40 giây); nếu có `COMPETITION_DB_NAME` thì **sau đó** reset DB thi đấu (xoá bảng → 15 migration → seed 39 người chơi, 8 giải, 3 buổi giao lưu — gồm dữ liệu cho trang công khai `/thi-dau`: 2 giải mở đăng ký online, 1 buổi sắp tới có 8 người đã đăng ký; thêm **15–23 phút** trên Aiven thật: seed gửi ~5.700 câu lệnh nối tiếp (đếm 07/10/2026; trước khi có trang công khai ~5.400), mỗi câu mất 0,15–0,23 s vì runner GitHub ở xa Aiven Singapore — cục bộ chỉ ~30 s; cả job 19–27 phút (đo 06/10/2026 trước khi thêm dữ liệu trang công khai: chạy tay 18 m 39 s, theo lịch 27 m 8 s; dữ liệu mới thêm khoảng 300 câu lệnh ≈ 1 phút, chưa đo lại trên Aiven), giới hạn 60 phút; trong lúc DB thi đấu bị dựng lại, API thi đấu của demo trả 503, nên đừng chạy tay lúc có người đang xem). DB thi đấu reset sau vì hồ sơ thi đấu trỏ `bd:customer:<id>` của DB chính; bước này lỗi thì job đỏ. Từ đó job tự chạy lúc 03:00 giờ Việt Nam mỗi đêm.
3. Lưu ý: GitHub tự tắt workflow theo lịch nếu repo công khai không có commit nào trong 60 ngày — khi đó vào tab Actions bật lại.

### 4.3 Render — web service
1. Đăng ký [render.com](https://render.com) bằng GitHub. (Theo Render, gói free không cần thẻ; nếu bị hỏi thẻ thì dừng lại cân nhắc.)
2. **New → Blueprint** → chọn repo này. Render đọc `render.yaml` ở gốc repo và tạo service `badminton-digital-demo`.
3. Render hỏi các biến để `sync: false`: điền `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL_CA` giống 4.2. Hai JWT secret do Render tự sinh.
4. Nếu Aiven free không có khu vực châu Á: sửa `region` trong `render.yaml` cho gần DB (độ trễ app ↔ DB quan trọng hơn người dùng ↔ app) rồi mới tạo Blueprint.
5. Deploy. Log phải có theo thứ tự: `[wait-for-db] DB sẵn sàng` → `[entrypoint] Migration xong` → `API running`.

### 4.3b Render — bật thi đấu (tuỳ chọn)
Image Render chứa cả competition-service, **chạy cạnh backend trong cùng container** (nghe `127.0.0.1:5100`, không mở ra ngoài). Để bật: điền `COMPETITION_DB_NAME` (tên database thứ hai ở 4.1) trong Environment của service — hai secret HMAC (`COMPETITION_EVENT_SECRET`, `COMPETITION_WEBHOOK_SECRET`) Blueprint đã tự sinh; **không phải dán khoá nào**: mỗi lần container khởi động, `backend/scripts/competition-boot.js` sinh một cặp khoá ES256 mới trong RAM và cấu hình cả hai process. Để trống = tắt, container chạy y như trước.
Log khi bật, theo thứ tự: `[entrypoint] Migration xong` → `competition-service chuẩn bị chạy nền` → `Khởi động server` → `Tích hợp competition-service đã bật` → (30–60 giây sau, vì gói free chỉ 0,1 CPU) `competition-service: migration xong, khởi động`. Trong lúc đó cổng thi đấu trả 503 `COMPETITION_UNAVAILABLE`, phần còn lại của app chạy bình thường. Service chết thì tự dựng lại sau 5 giây; migration DB thi đấu lỗi thì thử lại, **không** chạy service trên schema thiếu bảng.

### 4.3c Render — bật trợ lý ảo (tuỳ chọn, kế hoạch 77)
Image Render chứa cả assistant-service, chạy cạnh backend trong cùng container (nghe `127.0.0.1:5110`) **chỉ khi** đặt đủ ba biến trong Environment của service: `ASSISTANT_DB_NAME` (database thứ ba trong cùng service Aiven, tạo tay như 4.1 bước 4, vd `assistant_service`), `AI_API_KEY`, `AI_MODEL`. Secret chung giữa backend và service do container tự sinh mỗi lần khởi động. Thiếu một biến = trợ lý tắt, container chạy y như trước. Ba biến này **không có trong `render.yaml`** (thêm biến `sync: false` vào Blueprint đang chạy có thể bắt Render hỏi lại) — điền tay trong dashboard. Muốn reset đêm cả DB này thì thêm secret GitHub `ASSISTANT_DB_NAME`.
**Trước khi bật, đo RAM:** ba tiến trình chung 512 MB của gói free (đo trên máy 01/12/2026: backend ~130 MB, competition-service ~95 MB, assistant-service ~85–90 MB sau 41 lượt chat; heap của trợ lý giới hạn bằng `ASSISTANT_HEAP_MB`, mặc định 96). Sau khi bật, xem **Metrics → Memory** của Render vài ngày; chạm trần thì xoá `AI_API_KEY` để tắt trợ lý.
Log khi bật: `assistant-service chuẩn bị chạy nền` → `Khởi động server` → `assistant-service: migration xong, khởi động`.

### 4.4 Kiểm tra sau khi deploy
- `https://<tên>.onrender.com` mở được trang chủ; F5 ở một trang con không ra 404.
- Đăng nhập bằng từng tài khoản trong khối "Tài khoản thử nghiệm"; đăng nhập admin bằng `admin@badminton.com` + `DEMO_ADMIN_PASSWORD`.
- Mở `https://<tên>.onrender.com/api/v1/health`: trường `ip` phải là IP của bạn. Đo lần đầu deploy (05/10/2026): `TRUST_PROXY_HOPS=1` ra IP nội bộ của Render (10.x), `2` ra IP của Cloudflare (104.x, 162.158.x, 172.64–71.x…), `3` ra đúng IP người xem — nên `render.yaml` đặt 3. Nếu sau này lại ra IP proxy thì Render đã đổi hạ tầng: tăng/giảm số này trong dashboard rồi sửa `render.yaml` theo.
- Trang Sân: mở/đóng sân ở tab khác thấy cập nhật realtime.
- Có thi đấu: `GET https://<tên>.onrender.com/api/v1/competition/leaderboards/rating?category=MS` → 200 có dữ liệu demo (sau khi Demo reset đã seed DB thi đấu). Đăng nhập nhân viên rồi `GET /api/v1/competition/tournaments` → 3 giải demo của chi nhánh 1; đổi tên một khách ở trang Khách hàng → hồ sơ thi đấu đổi theo sau 1–2 giây. Chưa bật / service chưa dậy: 503 (`COMPETITION_DISABLED` / `COMPETITION_UNAVAILABLE`).

### 4.5 Giới hạn của gói miễn phí (đã biết, chấp nhận cho demo)
- **Render ngủ sau 15 phút không có request**, lần vào tiếp theo chờ ~1 phút. 750 giờ/tháng cho cả workspace.
- **Aiven tắt dịch vụ free khi lâu không dùng** (có email báo trước) và **phải tự vào dashboard bấm bật lại** — không tự dậy. Job reset mỗi đêm chạm DB hằng ngày nên giảm khả năng này.
- **Sơ đồ mặt bằng sân** sửa qua giao diện lưu trên ổ đĩa của container — mất khi Render cho service ngủ hoặc deploy lại, quay về 3 file mặc định.
- Dữ liệu demo tự về trạng thái seed lúc 03:00 mỗi đêm.
- **Chỉ chạy một bản sao:** bộ đếm giới hạn tần suất, bus thời gian thực của SSE và vòng lặp việc nền 5 phút (tự huỷ lịch chưa duyệt, đơn chuyển khoản quá hạn, đơn POS bỏ dở, dọn thông báo) đều nằm trong bộ nhớ từng tiến trình; gói free chỉ có một bản nên đúng, nhưng nếu scale ngang phải xử lý ba thứ này trước (xem `Architecture.md` mục 10).
- **Hai process trong một container 512 MB / 0,1 CPU** (khi bật thi đấu). Đo trên container giới hạn `--memory 512m --cpus 0.1`, MySQL bật TLS: RSS backend ~117 MB + service ~101 MB lúc rảnh, đỉnh khoảng 255 MB (docker stats 153 MiB) khi chịu 200 request đồng thời + 20 luồng SSE, không OOM. Khởi động nguội: `/health` xanh sau ~38 giây (bằng khi không có thi đấu), cổng thi đấu sẵn sàng sau ~90 giây.

### 4.6 Tuỳ chọn: giữ service không ngủ
Một dịch vụ ping miễn phí (vd cron-job.org) gọi `https://<tên>.onrender.com/health` mỗi 14 phút giữ service luôn thức (~744 giờ/tháng, vừa đủ hạn mức 750 giờ nếu workspace chỉ có một service free). Không làm trong code — tuỳ bạn quyết. **Hiện repo chưa có job ping nào**: workflow duy nhất có lịch là `demo-reset.yml` (03:00 giờ VN mỗi đêm), việc nó chạm DB hằng ngày chỉ giảm khả năng Aiven tắt dịch vụ free vì lâu không dùng chứ không bảo đảm, và không giữ Render thức.

### 4.7 Reset tay
Tab Actions → **Demo reset → Run workflow**. Hoặc từ máy mình (cần đủ biến như workflow):
```bash
cd backend
NODE_ENV=production ALLOW_DEMO_SEED=true DEMO_RESET_CONFIRM=<tên DB> DEMO_ADMIN_PASSWORD='...' \
  DB_HOST=... DB_PORT=... DB_NAME=... DB_USER=... DB_PASSWORD=... DB_SSL=true DB_SSL_CA=... \
  node scripts/demo-reset.js
```
Script từ chối chạy nếu `DEMO_RESET_CONFIRM` không bằng đúng tên DB sắp bị xoá.

---

## 5. Đường B — docker compose

### 5.1 Thành phần
- `docker/docker-compose.yml`: `mysql` (không mở ra mạng ngoài, chỉ `127.0.0.1:${MYSQL_HOST_PORT:-3307}`), `backend` (không publish cổng), `frontend` (nginx, `127.0.0.1:${FRONTEND_HOST_PORT:-8080}`).
- `docker/backend.Dockerfile`: Node 22, `NODE_ENV=production`, chạy bằng user `node`; `docker-entrypoint.sh` chờ DB (`scripts/wait-for-db.js`) → `db:migrate` → start. Migrate lỗi thì container dừng.
- `docker/frontend.Dockerfile` + `docker/nginx.conf`: proxy `/api`, `/static`, `/api-docs` sang backend, SSE không đệm, SPA fallback, cache `/assets/` dài hạn.
- Volume `layouts_data` giữ sơ đồ sân qua các lần `up --build`.
- Thi đấu (tuỳ chọn): service `competition` nằm sau **profile** `competition` — mặc định `docker compose up` **không** chạy nó. `mysql` tạo thêm database `competition_service` (script `docker/mysql-init/01-competition.sql`); `nginx.conf` có chỗ riêng không đệm cho luồng SSE `/api/v1/competition/…/stream`.

### 5.2 Chạy
```bash
cp backend/.env.example backend/.env      # sinh 2 JWT secret — xem comment trong file
cp docker/.env.example docker/.env        # điền DB_PASSWORD, DB_ROOT_PASSWORD
cd docker
docker compose up -d --build
```
Lần đầu (DB trống) backend chạy đủ migration trước khi nhận request — vài phút. Mở `http://127.0.0.1:8080`.

**Bật thi đấu:**
```bash
cd backend && npm run competition:keys -- --service-url http://competition:5100 --backend-url http://backend:5000
# chép khối 1 vào backend/.env, khối 2 vào services/competition-service/.env, rồi XOÁ backend/.keys/competition.env
cd ../docker && docker compose --profile competition up -d --build
```
Máy **đã có volume MySQL** (script init không chạy lại): tạo DB một lần — `docker compose exec mysql mysql -uroot -p -e "CREATE DATABASE IF NOT EXISTS competition_service CHARACTER SET utf8mb4; GRANT ALL ON competition_service.* TO 'bp_user'@'%';"`. Service tự chạy migration khi khởi động. Chưa chạy lệnh keys thì `docker compose up` thường vẫn như cũ (tính năng tắt).

### 5.3 Dữ liệu
- **Demo:** trong `docker/.env` đặt `DEMO_MODE=true`, `VITE_SHOW_DEMO_ACCOUNTS=true`, rồi seed:
  ```bash
  docker compose exec -e ALLOW_DEMO_SEED=true -e DEMO_RESET_CONFIRM=badminton_digital_management \
    -e DEMO_ADMIN_PASSWORD='...' backend node scripts/demo-reset.js
  ```
- **Vận hành thật:** không seed. Tạo admin đầu tiên:
  ```bash
  docker compose exec -e ADMIN_EMAIL=chu.san@example.com -e ADMIN_PASSWORD='<mật khẩu mạnh>' \
    -e ADMIN_FULL_NAME='Nguyễn Văn A' backend npm run create-admin
  ```
  Mật khẩu ≥ 12 ký tự, không trùng mật khẩu demo. Tuỳ chọn `ADMIN_PHONE`, `ADMIN_BRANCH_CODE`. Script từ chối nếu đã có admin đang hoạt động.

### 5.4 Mở ra internet (tự host trên VPS)
Compose chỉ bind `127.0.0.1`. Đặt reverse proxy có TLS trên host (Caddy, hoặc nginx + Certbot) trỏ vào `127.0.0.1:8080`, và đổi `TRUST_PROXY_HOPS` của backend trong compose thành `"2"` (thêm một hop). **Backup DB trước mọi lần migrate trên dữ liệu thật** — xem mục 7 và cảnh báo migration ở mục 8.

---

## 6. CI (GitHub Actions)
- `.github/workflows/ci.yml`: trên `push`/`pull_request` vào `main`, `develop` — backend `npm test` (Jest), frontend Vitest + `npm run build`, đều Node 22.
- Job `competition-service` (MySQL 8.4 riêng, `check-boundaries`, `npm test`) và job `docker-build` (build image Render + image service, kiểm trong image có đủ service và không lọt `.env` / `.keys` / `tests`, `docker compose config` có và không profile `competition`).
- `.github/workflows/demo-reset.yml`: reset dữ liệu bản demo (mục 4.2), kèm DB thi đấu nếu có secret `COMPETITION_DB_NAME`.
- Các action được ghim theo mã commit (có test kiểm). `ci.yml` chưa khai báo `permissions:` (R16 trong báo cáo bảo mật, còn mở).
- Chưa có: lint, `test:security` (cần DB, chạy tay), integration test backend với MySQL, Newman, build/push image, deploy tự động (Render tự deploy khi `main` có commit mới).

---

## 7. Sao lưu (Backup)
- **Bản demo (đường A):** dữ liệu là seed, tái tạo được bất cứ lúc nào bằng Demo reset — không cần backup.
- **Vận hành thật:** sao lưu MySQL hằng ngày, lưu **ra ngoài máy chủ**, và đã **diễn tập khôi phục** ít nhất một lần trước khi coi là "đã có backup" (kết quả diễn tập đầu tiên: `docs/05-extra/02-remediation/58-ket-qua-giai-doan-c.md`).

  **Sao lưu** — `cd backend && BACKUP_DIR=/mnt/backup npm run backup`. Cần client MySQL (`mysqldump`, `mysql`) trong PATH, hoặc đặt `MYSQLDUMP_BIN` / `MYSQL_BIN`. Dùng cùng biến `DB_*` (và `DB_SSL`, `DB_SSL_CA` khi nối Aiven) như ứng dụng; có `COMPETITION_DB_NAME` thì **dump luôn DB thi đấu ngay sau DB chính** (hai DB phải khôi phục cùng nhau vì hồ sơ thi đấu trỏ `bd:customer:<id>`).
  - Mỗi DB ra `<db>_<yyyyMMdd-HHmmss>.sql.gz` (giờ UTC) kèm `.manifest.json` (số dòng từng bảng, sha256, kích thước). `BACKUP_KEEP` (mặc định 14) bản mới nhất mỗi DB được giữ, bản cũ hơn tự xoá cùng manifest; tệp lạ trong thư mục không bao giờ bị đụng.
  - Mật khẩu **không** nằm trên dòng lệnh: script ghi một tệp cấu hình tạm quyền 0600 rồi xoá ngay. Dùng `--single-transaction` nên không khoá bảng khi hệ thống đang chạy.
  - Một bản chỉ được giữ lại khi `mysqldump` thoát 0 **và** tệp kết thúc bằng dòng `-- Dump completed` (không bị cắt); lỗi thì không để lại tệp nào, script thoát mã 1 — nối vào cảnh báo của cron/monitor.
  - Lịch gợi ý (cron, 03:00 hằng ngày): `0 3 * * * cd /opt/badminton/backend && BACKUP_DIR=/mnt/backup npm run backup >> /var/log/bd-backup.log 2>&1`, rồi đồng bộ `/mnt/backup` sang nơi khác máy (S3/rclone/ổ mạng). **Mất tối đa** dữ liệu của một chu kỳ (24 giờ với lịch trên); cần ít hơn thì chạy dày hơn, hoặc bật binary log của MySQL để khôi phục tới thời điểm bất kỳ (chưa làm).
  - Số dòng trong manifest đếm **sau** khi dump nên chỉ khớp tuyệt đối khi lúc đó không có ai ghi; trên hệ thống đang chạy, lệch vài dòng ở các bảng nhật ký/phiên là bình thường.

  **Khôi phục** — `node scripts/restore-db.js <tệp.sql.gz> --into <tên_db_đích> [--replace]`. Luôn nêu DB đích tường minh (script không tự chọn). Đích đã có bảng thì từ chối, trừ khi có **cả** `--replace` và `RESTORE_CONFIRM=<tên_db_đích>` (xoá sạch bảng cũ rồi nạp). Tạo DB đích nếu chưa có. Nạp xong, script so số dòng từng bảng với manifest và thoát mã 2 nếu lệch. Có thi đấu: khôi phục cả hai tệp **cùng một lần sao lưu**.
  - **Cách diễn tập không đụng dữ liệu thật:** khôi phục vào một DB mới (vd `bd_restore_test`), trỏ `DB_NAME` của một bản backend thử vào đó, đăng nhập và xem một vài màn hình; hoặc chạy `DB_NAME_TEST=bd_restore_test npm run test:security`. Làm lại sau mỗi lần đổi schema lớn và ít nhất mỗi quý.
  - **Khôi phục thật khi sự cố:** dừng ứng dụng → khôi phục vào DB trống (hoặc `--replace`) → `npm run migrate` (đưa schema lên bản hiện tại nếu bản sao lưu cũ hơn code) → chạy ứng dụng → kiểm tra `/api/v1/health` và đăng nhập. Tốc độ đo được: xem báo cáo 58 (phụ thuộc máy, chủ yếu do số bảng chứ không phải số dòng).
  - **Cảnh báo khi sao lưu hỏng (không cần dựng hạ tầng):** dùng "công tắc người chết" — chỉ báo **thành công** tới một dịch vụ kiểm tra định kỳ miễn phí (healthchecks.io, Better Stack…), dịch vụ đó gửi email/Slack khi quá hạn không thấy tín hiệu: `0 3 * * * cd /opt/badminton/backend && BACKUP_DIR=/mnt/backup npm run backup >> /var/log/bd-backup.log 2>&1 && curl -fsS -m 10 "$BACKUP_HEALTHCHECK_URL" > /dev/null`. Vì `&&`, lỗi sao lưu (mã thoát 1) thì **không** ping và cảnh báo tới đúng hạn; cũng bắt được trường hợp cron không chạy. Đã thử thật (kế hoạch 63): sao lưu DB không tồn tại → mã thoát 1, không để lại tệp nào, nhánh `&&` không chạy. Lịch cron dùng `MAILTO=<email>` cũng được nhưng chỉ báo lỗi chứ không báo "không chạy".
  - **Có thi đấu — đã diễn tập cả hai DB (kế hoạch 63):** `DB_NAME=bd_d3_walk COMPETITION_DB_NAME=comp_d3_walk npm run backup` ra hai tệp cùng lúc (37 bảng / 363 dòng và 23 bảng / 1762 dòng, ~1 giây); khôi phục vào hai DB mới mất 28 s và 22 s, cả hai khớp 100% số dòng theo manifest; mọi `bd:customer:<id>` trong DB thi đấu đều có khách tương ứng ở DB chính, cả bản gốc lẫn bản khôi phục (dữ liệu thử chỉ có 2 khách gắn tài khoản nên bằng chứng này yếu về độ phủ).
  - Giới hạn đã biết: chưa có sao lưu theo thời điểm (binary log), chưa tự mã hoá tệp sao lưu (bản sao lưu chứa dữ liệu khách và mật khẩu đã băm — giữ ở nơi có phân quyền, hoặc mã hoá bằng `gpg`/công cụ của kho lưu trữ), chưa thử qua TLS/Aiven.

---

## 8. Rollback và cảnh báo migration
- Code: Render giữ các bản deploy cũ (nút **Rollback** trên dashboard); compose thì `git checkout` bản trước rồi `up --build`.
- DB: **rollback = restore backup** (nếu có thi đấu: restore **cả hai** DB về cùng thời điểm; service có `SequelizeMeta` riêng). `db:migrate:undo:all` dừng giữa chừng ở `20260814100004-relax-customer-phone` và nhiều `down()` không đảo được khi đã có dữ liệu.
- ⚠️ Một số migration gộp/xoá dữ liệu không hoàn tác được qua `down` (`20260815300001-unify-customers-chain-wide.js`, `20260815000002-inventory-foundation.js`…). Backup đầy đủ trước khi chạy `db:migrate` trên dữ liệu thật.

---

### 8.1 Nâng cấp từ bản cũ (các thay đổi cần biết khi deploy)
Khi đưa code mới lên một môi trường đã có dữ liệu:
- **Migration mới** (Render tự chạy khi khởi động và khi reset đêm; compose chạy trong entrypoint; máy dev phải tự `npm run migrate`): `20261005100001-create-integration-outbox`, `20261005100002-create-integration-inbox` (tích hợp thi đấu), `20261015100001-add-session-revocation-columns-to-users` (thêm `token_version`, `previous_refresh_token`, `previous_refresh_expires_at` vào `users`), `20261016100001-create-customer-notifications` (thông báo cho khách). DB thi đấu có migration riêng và tự chạy khi dịch vụ khởi động. **Backup cả hai DB trước khi migrate trên dữ liệu thật.**
- **Phiên đăng nhập không bị ảnh hưởng khi deploy:** refresh token cũ (chưa có `jti`) vẫn đổi được sang cặp xoay vòng ở lần làm mới đầu; access token cũ (chưa có `tv`) vẫn dùng được cho tới lần thu hồi đầu tiên.
- **Chạy lại `npm ci`** ở `backend/` và `frontend/` (đã nâng `bcrypt`, `nodemailer`, `express`, `axios`, gỡ `multer`).
- **Tên miền ngoài mới ở frontend** (font, CDN, ảnh) phải thêm vào `CSP_DIRECTIVES` (`backend/src/utils/securityHeaders.js`) **và** `docker/nginx.conf`, nếu không trình duyệt chặn.
- **Sơ đồ mặt bằng sân** nằm ở file `backend/public/layouts/branch-<id>.json` trong container, không phải CSDL: compose có volume `layouts_data`, Render thì mất khi deploy lại (quay về 3 file mặc định).

## 9. Giám sát
- `GET /health`: liveness (process còn sống) — Render và compose dùng làm health check. Kèm `version` = 7 ký tự đầu của commit đang chạy.
- `GET /api/v1/health`: kèm `ip` để kiểm `TRUST_PROXY_HOPS`, và `version` như trên.
- **Kiểm deploy đã lên chưa:** so `version` với `git rev-parse --short HEAD`. Cần thế vì Render giữ instance cũ phục vụ cho tới khi instance mới qua health check — site vẫn sống **không** chứng minh bản mới đã lên. Trước khi có trường này, một lần deploy chỉ đổi kiểu cột là không có cách nào xác minh từ bên ngoài.
  Render tự đặt sẵn `RENDER_GIT_COMMIT`; nơi khác (compose, CI) truyền `GIT_COMMIT`. Không có hoặc giá trị không phải SHA → `dev`.
- **Log có cấu trúc (backend):** mỗi dòng stdout là một JSON (`pino`): `level`, `time` (ISO), `msg`, `service`, `version`, và **`requestId` trùng header `X-Request-Id`** của response — khách/nhân viên báo mã đó là tìm ra đúng chuỗi log. Mỗi request API có một dòng `msg:"request"` (`method`, `path` **không query**, `status`, `ms`, `userId`); 2xx/3xx = `info`, 4xx = `warn`, 5xx = `error` kèm `stack`. `LOG_LEVEL` (mặc định `info`; `debug` bật cả dòng `/health`). Không bao giờ ghi body, query, header, mật khẩu, token; email trong log đã che (`n***@gmail.com`). Gom log: Render/Docker đã thu stdout — lọc theo `level:error` hoặc `requestId`. Chưa có xoay vòng/lưu trữ lâu dài ngoài những gì nền tảng đó cung cấp.
- **Báo lỗi lên Sentry (tuỳ chọn, tắt mặc định):**
  - Backend: đặt `SENTRY_DSN` (+ `SENTRY_ENVIRONMENT` tuỳ chọn; bản phát hành lấy từ `GIT_COMMIT`/`RENDER_GIT_COMMIT`). Chỉ gửi **lỗi máy chủ** (5xx, tác vụ nền lỗi, `uncaughtException`, `unhandledRejection`, mất kết nối DB lúc khởi động) — lỗi 4xx không phải sự cố nên không gửi. Không có DSN thì SDK không được nạp.
  - Frontend: đặt `VITE_SENTRY_DSN` **lúc build** (Vite nhúng vào bundle; đổi thì phải build lại). SDK nạp động nên bản không bật không nặng thêm. Chỉ gửi lỗi chưa bắt và lỗi render; không breadcrumb, không đo hiệu năng.
  - **Bật frontend thì phải mở CSP:** đặt `CSP_CONNECT_EXTRA=https://oXXXX.ingest.sentry.io` (origin trong DSN; nhiều origin cách nhau dấu phẩy; chỉ nhận `https://host[:port]`, sai dạng thì server **không khởi động**) và thêm cùng origin vào `connect-src` của `docker/nginx.conf` nếu chạy đường B.
  - Quyền riêng tư: mọi sự kiện đi qua bộ lọc (`sentryScrub`) trước khi rời máy — che email/SĐT/token trong thông báo lỗi, bỏ body, query, header, cookie, IP, tên máy; người dùng chỉ là **id số**. Đây là dữ liệu khách ở dịch vụ bên ngoài: dùng gói/khu vực phù hợp chính sách của quán, và xem lại mục "giới hạn" trong báo cáo 58.
- **Giới hạn: chỉ chạy MỘT instance backend (kế hoạch 57, N3).** Một số trạng thái nằm trong RAM của tiến trình, nên chạy hai bản sao song song (Render "scale", compose `--scale`) sẽ sai:
  - **Rate limit** (đăng nhập 10/15 phút/IP, đăng ký 5/giờ/IP, đặt sân của khách, cổng thi đấu, webhook) dùng bộ nhớ trong: mỗi instance đếm riêng nên giới hạn thực tế nhân lên theo số instance.
  - **Realtime SSE** (`utils/realtimeBus`, bộ đếm `streamGuard`): sự kiện chỉ tới được các kết nối đang mở trên **cùng** instance — thiết bị ở instance khác không thấy đặt sân/đơn mới cho tới lần tải lại. Cần Redis pub/sub (hoặc tương đương) trước khi scale ngang.
  - **Tác vụ nền mỗi 5 phút** (`server.js`: huỷ đơn quá hạn, nhắc lịch, dọn phiên/thông báo…) chạy trong **mọi** instance. **Đã đo thật (kế hoạch 63, M2):** hai tiến trình chạy cùng lúc trên một DB với 30 lịch chờ duyệt quá hạn, 20 lịch cần nhắc, 6 đơn online quá hạn — mỗi lịch bị huỷ đúng **1** lần (1 dòng kiểm toán, 1 thông báo), mỗi lịch được nhắc đúng **1** lần, hàng về kệ đúng **1** lần (kho 12 → 18, mỗi dòng đơn đúng 1 phiếu trả); hai instance chia nhau việc (vd 14 + 6 lượt nhắc) chứ không làm trùng. Lý do: mỗi tác vụ khoá dòng (`FOR UPDATE`) hoặc "giành" bằng cập nhật có điều kiện rồi kiểm lại trạng thái. **Chưa đo:** `competitionFeeSweep`, `purgeExpiredSessions`, `purgeOldNotifications` (đọc code thấy idempotent, chưa chạy đua), và email nhắc thật (chỉ đo thông báo trong ứng dụng; email gửi sau khi giành được lịch nên cũng chỉ một lần theo lý thuyết). Vì thế **không cần `GET_LOCK`** cho các tác vụ đã đo; rào cản scale ngang còn lại là rate limit, SSE và tệp sơ đồ sân bên dưới.
  - **Sơ đồ mặt bằng sân** là tệp `backend/public/layouts/branch-<id>.json` trên đĩa của instance (xem mục 8.1) — hai instance sẽ thấy hai bản khác nhau.
  - Dispatcher gửi sự kiện sang service thi đấu thì **đã** an toàn khi có nhiều bản sao (`FOR UPDATE SKIP LOCKED`).
  Vì vậy bản Render demo và compose đều đặt **một** instance; muốn chịu tải hơn thì tăng cấu hình máy trước, đừng tăng số bản sao.
- Chưa có readiness chạm DB và cảnh báo chủ động (email/Slack khi lỗi tăng) — Sentry có thể làm việc này khi đã bật.

---

## 10. Checklist trước khi release
- [ ] CI xanh (Jest, Vitest, build).
- [ ] Biến môi trường production đúng; không dùng giá trị mặc định/dev. Hai JWT secret ngẫu nhiên khác nhau.
- [ ] Chọn đúng **một** chế độ:
  - **Demo công khai:** `DEMO_MODE=true`, `VITE_SHOW_DEMO_ACCOUNTS=true`, seed bằng Demo reset với `DEMO_ADMIN_PASSWORD` bí mật.
  - **Vận hành thật:** không seed, `npm run create-admin`, `DEMO_MODE=false`, `VITE_SHOW_DEMO_ACCOUNTS=false`.
- [ ] `GET /api/v1/health` trả `ip` là IP của bạn và `version` bằng `git rev-parse --short HEAD` (bản mới đã thật sự lên).
- [ ] Đã chạy migration mới (mục 8.1) trên cả hai DB và `npm ci`; `ENABLE_API_DOCS` để trống ở production trừ khi cố ý bật.
- [ ] Một instance backend duy nhất (mục 9); `LOG_LEVEL` để `info`; nếu bật Sentry: đã thử một lỗi thật hiện lên và `CSP_CONNECT_EXTRA` khớp origin trong DSN frontend.
- [ ] Sao lưu: cron `npm run backup` đã chạy ít nhất một lần thành công, bản sao lưu nằm ngoài máy chủ, và **đã diễn tập khôi phục** (mục 7).
- [ ] Email: nếu muốn gửi mail quên mật khẩu và thông báo, điền đủ `MAIL_*`; để trống thì thông báo vẫn có trong ứng dụng, chỉ không có email.
- [ ] Thi đấu — chọn một: **tắt** (không đặt `COMPETITION_*` / `COMPETITION_DB_NAME`; `/api/v1/competition/*` trả 503 `COMPETITION_DISABLED`) hoặc **bật** (mục 3.1b + 4.3b hoặc 5.2; DB thứ hai đã tạo; hai DB cùng được backup).
- [ ] Thanh toán chuyển khoản — chọn một:
  - **Tắt** (bản demo): để trống 4 biến `PAYMENT_*`. `GET /api/v1/public/branches` trả `transferEnabled: false`, `POST /api/v1/payments/webhook` trả 503.
  - **Bật:** đủ `PAYMENT_BANK_ID`, `PAYMENT_BANK_ACCOUNT_NO`, `PAYMENT_BANK_ACCOUNT_NAME` (tài khoản thật của quán) và `PAYMENT_WEBHOOK_SECRET`; khai cùng secret ở dịch vụ báo có. Thử một đơn nhỏ.
- [ ] Trần giảm giá tay của nhân viên (Cài đặt → "Nhân viên giảm giá tay tối đa", mặc định 10%) đúng chính sách.
- [ ] Chính sách giữ chỗ `booking_policy` (mặc định: khách giữ tối đa 5 lịch, lịch chưa duyệt tự huỷ sau 24 giờ nhưng không muộn hơn 60 phút trước giờ bắt đầu) đúng ý quán; chưa có màn hình chỉnh, đổi bằng `PUT /settings`.
- [ ] Giờ nhận đặt sân (`operating_hours`, mặc định 05:00–23:00) và múi giờ của từng chi nhánh (`branches.timezone`) đúng thực tế.
- [ ] README có hướng dẫn chạy cho người xem portfolio; có video demo ngắn phòng khi bản live đang ngủ/tắt lúc phỏng vấn.

---

## 11. Lịch sử thay đổi

| Phiên bản | Ngày | Thay đổi chính |
|---|---|---|
| v1.x | — | Các bản trước khi viết lại |
| v2.0 | 25/09/2026 | Viết lại theo hai đường: Render + Aiven và docker compose; biến môi trường, backup, rollback, kiểm tra sau deploy; thi đấu tuỳ chọn |
| v2.1 | 18/10/2026 | Cập nhật số migration (44 và 15); thêm biến `ENABLE_API_DOCS`, `FRONTEND_DIST_DIR`, `GIT_COMMIT`, `DB_NAME_TEST`; mục 8.1 nâng cấp từ bản cũ; ghi rõ chưa có job giữ không ngủ; giới hạn "chỉ một bản sao"; bổ sung checklist phát hành; CI hiện trạng |

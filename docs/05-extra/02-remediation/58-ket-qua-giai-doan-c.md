# Kết quả kế hoạch 57 — Giai đoạn C (hướng portfolio)

Nhánh `feat/giai-doan-c-thanh-toan-sandbox`. Báo cáo được viết dần theo từng mục: **M1, M2 và M3 xong (dưới đây)**.

## M1 — Thanh toán VNPay cho đơn hàng cửa hàng online

### Đã làm
- **Lõi thuần** `backend/src/utils/vnpay.js`: dựng URL thanh toán (HMAC-SHA512, tham số sắp xếp và mã hoá URL đúng kiểu VNPay 2.1.0), kiểm chữ ký bằng `timingSafeEqual`, đổi số tiền ×100, mã `vnp_TxnRef` mỗi lần thử một mã mới (`<số hoá đơn>-<mốc base36>`), bảng mã trả lời IPN (`00/01/02/04/97/99`).
- **Cấu hình fail-closed** (`paymentConfig.getVnpayConfig`): bật khi đủ `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` (≥ 32 ký tự), `VNPAY_RETURN_URL`; `VNPAY_URL` mặc định là **cổng sandbox**. Thiếu → chọn VNPay bị 400, IPN/return bị 503. `/public/branches` có thêm cờ `vnpayEnabled`.
- **API** (đã vào Postman, `docs:build` khớp 1-1 với 131 route):
  - `POST /my-orders/:id/vnpay-url` — khách, chỉ đơn của mình (đơn người khác → 404), đơn còn mở + giao dịch còn chờ + chưa quá hạn (không thì 409); hạn của cổng = hạn 30 phút của đơn.
  - `GET /payments/vnpay/ipn` — **nơi duy nhất** đổi đơn sang đã trả. Kiểm: chữ ký và mã website (97) → hoá đơn thuộc cổng VNPay (01) → số tiền (04, ghi `payment.webhook_rejected`) → đã xác nhận (02) → cổng báo thất bại (00, ghi `payment.vnpay_declined`, đơn giữ `open`). Phần đổi trạng thái tiền **dùng lại `processWebhook`**, nên vẫn khoá dòng, chặn dùng lại mã giao dịch, không hồi sinh đơn đã huỷ, cộng điểm khách đúng một chỗ.
  - `GET /payments/vnpay/return` — chỉ kiểm chữ ký và trả trạng thái **thật từ DB** (`paid`), không tin tham số trên URL.
- **Đặt đơn**: `paymentMethod: 'vnpay'` được lưu là `transfer` + `Payment.provider = 'vnpay'` (không đổi ENUM, không migration); đơn VNPay không có QR VietQR.
- **Frontend**: lựa chọn "Thanh toán qua VNPay" ở trang xác nhận đơn (chỉ hiện khi chi nhánh báo `vnpayEnabled`) → đặt xong chuyển thẳng sang cổng; thẻ "Thanh toán qua VNPay" + đếm ngược ở trang đơn để thử lại; trang kết quả `/thanh-toan/vnpay` (đang xác nhận → tự hỏi lại mỗi 3 s tối đa 10 lần → thành công / thất bại có lý do / không xác minh được). Chỉ chuyển hướng tới `https://*.vnpayment.vn`.
- Tài liệu: `CLAUDE.md`, `DeploymentGuide.md` (bảng biến môi trường + IPN URL), `backend/.env.example`.

### Kiểm chứng
| Kiểm tra | Kết quả |
|---|---|
| Backend `npm test` | 998/998 (66 file; thêm `vnpay.test.js` 14 test, trong đó chữ ký so với **vector tính độc lập bằng Python**) |
| `test:security` | 236/237 — 19 test mới `payments.vnpay.security.test.js` đều qua (chạy lại hai lần liên tiếp vẫn qua); 1 test cũ `booking-flow` (vòng đời đặt → checkout) **gãy vì giờ chạy**, xem "Chưa chắc / giới hạn" |
| Frontend vitest | 596/596 (thêm 15 test `vnpayFlow`) |
| Lint | 0 lỗi, 21 cảnh báo (không đổi) |
| `docs:build` | 131 route, khớp 1-1 |
| Build frontend | thành công |

**Đi luồng thật trên Chrome** (`57-anh/m1-vnpay-luong-that.js`, log `m1-log.json`, 11 ảnh `m1-*.png`; laptop 1366×900 và điện thoại 390×844), backend chạy code nhánh với khoá VNPay giả:
1. Trang xác nhận đơn có lựa chọn VNPay; chọn và đặt → trình duyệt **thật sự rời sang `sandbox.vnpayment.vn`**; URL gửi đi **ký đúng** (kiểm lại bằng cùng khoá), số tiền ×100 đúng, `vnp_ReturnUrl` đúng, hạn thanh toán = hạn 30 phút của đơn.
2. Trang đơn: có nút VNPay + đếm ngược, không có QR VietQR; bấm nút → sang cổng lần nữa với mã tham chiếu **mới**.
3. Quay về với mã 24 (khách huỷ ở cổng) → "Thanh toán chưa thành công" + lý do, đơn vẫn `open`.
4. Quay về thành công khi IPN chưa tới → "Đang xác nhận"; sau khi IPN tới trang **tự** đổi sang "Thanh toán thành công", đơn `paid`; gửi IPN lần hai → `02`.
5. Trang đơn sau khi trả: không còn nút, hiện đã thanh toán.
6. URL quay về bị sửa số tiền → "Không xác minh được kết quả", không lộ nút xem đơn.
7. Điện thoại: lựa chọn VNPay và trang đơn hiển thị đúng, không tràn ngang.
Bắt được và đã sửa trong lúc làm: ô lựa chọn chưa cuộn tới trong ảnh; nhãn "Giao dịch: Chuyển khoản" ở trang đơn VNPay nay ghi "VNPay".

### Chưa chắc / giới hạn (nói thẳng)
- **Khoá VNPay trong mọi lần thử là khoá giả.** Cổng sandbox thật trả "Không tìm thấy website" vì mã website giả — điều này **chứng minh URL đi đúng chỗ nhưng chưa chứng minh VNPay chấp nhận chữ ký của mình**. Chữ ký đã khớp vector độc lập và đúng tài liệu 2.1.0, nhưng vòng "trả tiền thật trên cổng sandbox" **chỉ làm được khi có `TMN_CODE` + `HASH_SECRET` sandbox của chủ dự án**. Phần quay về/IPN do script **tự ký** bằng khoá giả để mô phỏng điều VNPay gửi.
- **IPN thật cần địa chỉ công khai** (`localhost` VNPay không gọi vào được) — chỉ bản Render demo nhận được; chưa thử.
- **CSP chưa thử trong bản production**: Vite dev không gắn CSP của backend; chuyển trang sang domain khác bằng `location.assign` không bị CSP chặn theo lý thuyết, nhưng chưa quan sát trên bản build chạy sau backend.
- **Test cũ `booking-flow` gãy vì giờ chạy (khả năng cao, chưa chứng minh):** test tìm khung giờ còn trống **của hôm nay** từ 22:00 xuống 05:00; lúc chạy đã gần 23:30 (giờ đóng cửa 23:00) nên mọi khung đều "đã qua". Mã VNPay không đụng tới đặt sân. Cần chạy lại ban ngày để xác nhận.
- Hoàn tiền qua cổng **chưa làm** (đã nêu ở kế hoạch). Đặt sân online vẫn trả tại quầy.
- Không có giới hạn tốc độ riêng cho hai route VNPay công khai (như webhook hiện có); mỗi request đều phải có chữ ký đúng mới làm gì được.

## M2 — Sao lưu và khôi phục có diễn tập

### Đã làm
- `backend/scripts/backup-db.js` (`npm run backup`) và `restore-db.js` (`npm run restore`); phần thuần có test ở `scripts/lib/backupLib.js`, phần chạy lệnh ở `dumpRunner.js` (test được bằng một "máy dump giả") và `mysqlTools.js`.
- Sao lưu: mỗi DB một `<db>_<yyyyMMdd-HHmmss>.sql.gz` (UTC) + `.manifest.json` (số dòng từng bảng, sha256, kích thước); DB thi đấu được dump ngay sau DB chính nếu có `COMPETITION_DB_NAME`; giữ `BACKUP_KEEP` (mặc định 14) bản mới nhất mỗi DB, xoá cả manifest, **không đụng tệp lạ**; mật khẩu qua tệp cấu hình tạm 0600, không ra dòng lệnh; hỗ trợ TLS (`DB_SSL`, `DB_SSL_CA` dạng PEM/base64/đường dẫn).
- Một bản chỉ được giữ khi `mysqldump` thoát 0 **và** tệp kết thúc bằng `-- Dump completed`; lỗi thì không để lại tệp nào (kể cả `.part`) và không đè bản tốt có sẵn.
- Khôi phục: bắt buộc nêu `--into <db>`; đích đã có bảng thì từ chối trừ khi có `--replace` **và** `RESTORE_CONFIRM=<db>`; tên DB lạ bị từ chối; so số dòng với manifest và thoát mã 2 nếu lệch.
- `DeploymentGuide.md` mục 7 viết lại (quy trình, cron gợi ý, mất tối đa bao nhiêu dữ liệu, cách diễn tập, khôi phục khi sự cố, giới hạn) + dòng mới trong checklist mục 10.

### Diễn tập thật (DB `bd_b2_test`, MySQL 9.5 trên Windows)
| Bước | Kết quả |
|---|---|
| Sao lưu | 36 bảng, **4.334 dòng**, tệp 191 KB, **0,6–0,9 giây** |
| Khôi phục vào DB trống `bd_restore_test` | 44,3 giây, **khớp 36/36 bảng, 4.334/4.334 dòng** với manifest |
| Nạp lần hai không `--replace` | bị từ chối, DB đích nguyên vẹn |
| `--replace` thiếu `RESTORE_CONFIRM` | bị từ chối |
| `--replace` + confirm đúng (làm hai lần) | xoá 36 bảng, nạp lại 46,2 và 51,3 giây, vẫn khớp 4.334/4.334 |
| Tên DB đích `x;drop` | bị từ chối |
| Sai mật khẩu DB | báo lỗi rõ, **không để lại tệp nào** |
| `BACKUP_KEEP=2` chạy 3 lần | còn đúng 2 bản mới nhất + manifest của chúng |
| `test:security` trên DB **đã khôi phục** | **236/237** — giống hệt kết quả trên DB gốc; test duy nhất gãy là `booking-flow` (cùng nguyên nhân giờ chạy đã nêu ở M1) |
| Test đơn vị mới | `backupLib` 10 + `dumpRunner` 5 (dump cắt dở, thoát mã lỗi, không có lệnh, không đè bản tốt) |

Hai lỗi thật bắt được nhờ chạy thật (không lộ ra ở lần đầu viết mã), đã sửa và có test: (1) script thoát **im lặng** không ghi gì khi `mysqldump` đóng trước luồng ghi tệp (đăng ký sự kiện muộn); (2) khi lỗi, tệp `.part` **còn sót** trên Windows vì luồng ghi chưa đóng.

### Chưa chắc / giới hạn (nói thẳng)
- **Mới thử trên MySQL 9.5 ở máy dev Windows, DB nhỏ (4,3 nghìn dòng).** Chưa thử với Aiven/MySQL 8 qua TLS (đã viết đường TLS nhưng **chưa chạy thật**), chưa thử DB lớn, chưa thử Linux/cron thật.
- **Thời gian khôi phục ~45–50 giây là do số bảng, không do số dòng** (36 lệnh `CREATE TABLE`, mỗi bảng ~1 giây trên máy này); chưa tối ưu. Với DB lớn hơn thì sẽ khác.
- Số dòng trong manifest đếm **sau** khi dump; diễn tập này khớp tuyệt đối vì lúc đó không có ai ghi. Trên hệ thống đang chạy, lệch nhỏ ở bảng nhật ký là bình thường — script sẽ báo lệch (mã 2), cần người đọc.
- Chưa có sao lưu theo thời điểm (binary log), chưa mã hoá tệp sao lưu, chưa có cảnh báo tự động khi cron thất bại; DB thi đấu chưa được diễn tập (không bật trong môi trường này, chỉ có đường mã + test tên DB).
- Một test cũ `priceCalculator.test.js` gãy **một lần** trong lúc chạy cả bộ song song (khi máy đang khôi phục DB và chạy test bảo mật cùng lúc); chạy riêng ba lần đều qua. Nghi do tải máy, chưa tái hiện được.
- DB tạm `bd_restore_test` (bản khôi phục dùng để diễn tập) vẫn còn trong MySQL của máy dev; tệp sao lưu nằm ở thư mục scratchpad của phiên, không đưa vào git.

## M3 — Log có cấu trúc, báo lỗi Sentry, ghi chú một instance

### Đã làm
- **Log backend** (`utils/logger.js`, pino — cùng thư viện với service thi đấu): mỗi dòng stdout là JSON (`level` chữ, `time` ISO, `msg`, `service`, `version`); **`requestId` tự gắn vào mọi dòng trong một request và trùng header `X-Request-Id`** (đọc từ `requestContext`, 55 chỗ gọi log không phải truyền `req`). Mỗi request `/api/*` có một dòng `request` (đường dẫn **không query**, mã, ms, id người dùng; không body/IP) — 2xx/3xx info, 4xx warn, 5xx error. Mọi `console.*` trong `src/` (trừ migration/config) đã chuyển sang logger; 6 tác vụ nền chạy qua `runJob` (log + báo Sentry khi lỗi, không làm các tác vụ khác ngừng). `LOG_LEVEL` (mặc định info, `silent` khi test).
- **Che bí mật**: khoá nhạy cảm (`password`, `token`, `authorization`, `cookie`, `secret`, `vnp_SecureHash`…) bị che ở gốc và hai cấp lồng; `errorFields(err)` chỉ lấy tên/thông báo/mã DB/stack — **không** mang `instance` (cả bản ghi có `passwordHash`) hay câu SQL của lỗi Sequelize; email trong log gửi mail đã che (`n***@gmail.com`; trước đây log in nguyên địa chỉ).
- **Sentry, tắt mặc định** — backend (`utils/sentry.js`, `sentryScrub.js`) bật khi có `SENTRY_DSN`; frontend (`utils/errorReporting.js`) bật khi build có `VITE_SENTRY_DSN`, nạp động (bundle chính **348,8 kB**, không đổi so với trước khi thêm; chunk Sentry 477 kB / 161 kB gzip chỉ tải khi bật). Chỉ gửi lỗi máy chủ (5xx, tác vụ nền, uncaughtException/unhandledRejection, mất kết nối DB lúc khởi động) và lỗi chưa bắt/lỗi render ở trình duyệt; không tracing, không breadcrumb ở frontend. Bộ lọc trước khi rời máy: che email/SĐT/JWT/Bearer/chuỗi hex dài trong thông báo; bỏ body, query, header, cookie, IP, tên máy; người dùng chỉ là **id số**. Lỗi không đáng báo (tải chunk thất bại sau deploy, `ResizeObserver`, `Script error`) bị bỏ.
- **`uncaughtException`/`unhandledRejection`**: log fatal + báo Sentry + flush rồi **thoát mã 1** (giữ hành vi sập mặc định của Node, không sống tiếp ở trạng thái không rõ); không đăng ký khi test.
- **CSP**: `CSP_CONNECT_EXTRA` (danh sách origin `https://host[:port]`) thêm vào `connect-src`; không đặt = CSP y như cũ; sai dạng (`*`, `http:`, có đường dẫn…) thì server **không khởi động**.
- **N3 — giới hạn một instance** (không code): `DeploymentGuide.md` mục 9 liệt kê cái gì nằm trong RAM của tiến trình (rate limit, bus SSE + `streamGuard`, 6 tác vụ nền 5 phút, tệp sơ đồ sân) và hậu quả khi chạy hai bản sao; dispatcher sang service thi đấu thì đã an toàn nhiều bản (`SKIP LOCKED`). Cùng mục: bảng biến môi trường + `.env.example` (cả frontend), checklist mục 10, `CLAUDE.md`.

### Kiểm chứng
| Kiểm tra | Kết quả |
|---|---|
| Backend `npm test` | 1049/1049 (71 file; thêm `logger` 11, `sentryScrub` 15, `sentry` 3, CSP extra 10, và sửa 2 test cũ cho khớp) |
| Frontend vitest | 608/608 (thêm 12 test `errorReporting`) |
| `test:security` | **237/237** (11 file) |
| Lint / build / `docs:build` | 0 lỗi / thành công / 131 route khớp |
| `npm audit --omit=dev` | backend **10 (giữ nguyên baseline)**, frontend 3 (giữ nguyên) — xem "đã bắt được" dưới |

**Chạy server THẬT, gây lỗi THẬT** (`57-anh/m3-log-sentry-luong-that.js`, log `m3-log.json`; một "ingest giả" đứng làm Sentry, SDK thật gửi qua mạng thật):
- A (server khoẻ + DSN): log JSON hợp lệ 100%; `GET` 200 = info, đăng nhập sai 401 = warn; `requestId` trong log **khớp header response**; query `?token=…`, email và mật khẩu của body **không có trong log**; Sentry nhận **0** sự kiện (4xx không phải sự cố).
- B (DB sai mật khẩu → request thật ra **500**): khách chỉ thấy "Lỗi máy chủ nội bộ."; log `error` có `requestId`, `status`, `path`, `errName: SequelizeAccessDeniedError`, `stack`; log mất kết nối DB lúc khởi động; ingest nhận **2** sự kiện (mất kết nối DB lúc khởi động + lỗi 500) với `requestId` đúng, tag `GET /api/v1/public/branches`, môi trường, bản phát hành (commit), **không** có query/token Bearer/mật khẩu DB.
- C (khoẻ, **không** DSN): 0 request tới ingest — tắt thật sự; log và dòng truy cập vẫn bình thường.

Đã bắt được và sửa trong lúc làm: (1) **`@sentry/node` 8.x kéo theo 22 cảnh báo `npm audit` mới** (OpenTelemetry, `uuid`) — backend từ 10 lên 32; nâng lên 11.16 đưa **về đúng 10 (baseline)**, các test và chạy thật đều lặp lại trên bản 11.16 (bản này cũng không còn gửi thêm phong bì "session"); (2) test `errorHandler` cũ kiểm "log không lộ bí mật" bằng cách theo dõi `console.error` — sau khi chuyển logger nó **qua mà vô nghĩa**; đã viết lại theo dõi logger và thêm ràng buộc phải thật sự có log; (3) `requestContext` thiếu `requestId` (test cũ khoá hình dạng object, đã cập nhật).

Tình cờ có bằng chứng cho M1/M2: `test:security` chạy lúc 00:18 (sáng hôm sau) ra 237/237 — test `booking-flow` từng gãy lúc 23:30 giờ đây **qua**, ủng hộ giả thuyết "gãy vì chạy sau giờ đóng cửa" (chưa phải chứng minh trực tiếp). `priceCalculator` cũng không gãy lại.

### Chưa chắc / giới hạn (nói thẳng)
- **Chưa thử với Sentry.io thật** (không có tài khoản/DSN): đường SDK → bộ lọc → HTTP đã chạy thật tới một ingest giả, nhưng giao diện Sentry chưa được thấy; chưa thấy lỗi **trình duyệt** hiện lên (chỉ có test đơn vị cho bộ lọc frontend, và bản build có chunk lazy; chưa chạy Chrome với DSN).
- **Bật Sentry frontend ở production cần CSP đúng** — `CSP_CONNECT_EXTRA` đã có test nhưng chưa quan sát trình duyệt chặn/cho gửi trên bản build thật; `docker/nginx.conf` **chưa sửa** (chỉ ghi trong hướng dẫn, vì origin phụ thuộc DSN của chủ dự án).
- **Quyền riêng tư**: bộ lọc là hàng rào chính; chuỗi lạ không khớp mẫu (ví dụ tên người trong thông báo lỗi tự viết) vẫn có thể lọt. Dùng dịch vụ bên ngoài = đưa dữ liệu ra ngoài; quyết định bật hay không là của chủ dự án.
- Tác vụ nền lỗi lặp lại (DB sập) sẽ gửi nhiều sự kiện giống nhau — Sentry gộp theo vân tay nhưng chưa đặt ngưỡng tần suất riêng.
- **Chưa kiểm chạy hai instance** (N3 chỉ là tài liệu): "chạy đồng thời tác vụ nền có an toàn không" là điều chưa biết, đã ghi là chưa kiểm.
- Chưa có cảnh báo chủ động (email/Slack) khi tỉ lệ lỗi tăng, và log chưa được lưu trữ/xoay vòng ngoài thứ nền tảng (Render/Docker) cung cấp.

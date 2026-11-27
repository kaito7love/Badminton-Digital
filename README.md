<div align="center">

# 🏸 Badminton Digital Management

**Hệ thống quản lý chuỗi sân cầu lông: đặt sân, vận hành, bán lẻ, báo cáo và thi đấu.**

[![CI](https://github.com/kaito7love/Badminton-Digital/actions/workflows/ci.yml/badge.svg)](https://github.com/kaito7love/Badminton-Digital/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

[**Bản demo trực tuyến**](https://badminton-digital-demo.onrender.com) ·
[Xem nhanh](#xem-nhanh) ·
[Điểm nhấn kỹ thuật](#điểm-nhấn-kỹ-thuật) ·
[Tài khoản demo](#tài-khoản-demo) ·
[Kiến trúc](#kiến-trúc) ·
[Kiểm thử](#kiểm-thử) ·
[English](README.en.md)

</div>

## Xem nhanh

Một chuỗi sân cầu lông nhiều chi nhánh. Khách đặt sân và mua đồ trên web; nhân viên mở sân, tính tiền, bán lẻ và quản lý kho tại quầy; quản lý xem báo cáo. Phần **thi đấu** (giải đấu, giao lưu, chấm điểm trực tiếp, xếp hạng) là một dịch vụ độc lập có CSDL riêng.

> **Dùng thử:** <https://badminton-digital-demo.onrender.com>, đăng nhập bằng [tài khoản demo](#tài-khoản-demo).
> Demo chạy trên gói miễn phí của Render nên **lần mở đầu có thể mất 30–60 giây** để máy chủ thức dậy. Dữ liệu tự về trạng thái ban đầu lúc 03:00 mỗi đêm.

<p align="center">
  <img src="docs/readme/dat-san.gif" width="960" alt="Khách chưa đăng nhập chọn khung 18:00 ở trang Đặt sân, đăng nhập giữa chừng, quay lại thấy lựa chọn được giữ nguyên, xác nhận và thấy lịch ở trang Lịch đặt sân">
</p>
<p align="center"><sub>Đặt sân: chọn giờ khi chưa đăng nhập → đăng nhập giữa chừng → lựa chọn được giữ nguyên → xác nhận → lịch hiện ở "Lịch đặt sân".</sub></p>

### Ảnh màn hình

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/readme/dat-san.jpg" alt="Trang Đặt sân trên laptop: lưới 4 sân × từng giờ trong ngày, ô đã kín gạch chéo, giờ cao điểm viền vàng"><br><sub><b>Đặt sân</b>: lưới sân × giờ của một ngày, giá theo giờ cao điểm.</sub></td>
    <td width="50%" valign="top"><img src="docs/readme/so-do.jpg" alt="Sơ đồ mặt bằng chi nhánh: vị trí 4 sân, khu khách ngồi nghỉ, quầy thu ngân, showroom, bãi xe"><br><sub><b>Sơ đồ mặt bằng</b>: chạm một sân để xem lịch của sân đó.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/quay-san.jpg" alt="Màn hình Quản lý sân của nhân viên: hai sân đang chơi có đồng hồ tính giờ, phụ kiện đã gọi và nút Đóng sân và tính tiền"><br><sub><b>Quầy</b>: sân đang chơi, đồ đã gọi, đóng sân và tính tiền.</sub></td>
    <td valign="top"><img src="docs/readme/bao-cao.jpg" alt="Báo cáo doanh thu của admin: tổng doanh thu, tỉ lệ lấp đầy sân, doanh thu phụ kiện và biểu đồ 7 kỳ gần nhất"><br><sub><b>Báo cáo</b>: doanh thu theo chi nhánh, xuất Excel/PDF.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/thi-dau.jpg" alt="Trang công khai của một buổi giao lưu đang diễn ra: 3 sân đang đánh với tỉ số trực tiếp, người chơi ẩn danh hiện là Thành viên kèm mã"><br><sub><b>Thi đấu</b>: tỉ số trực tiếp, xem không cần đăng nhập; người chơi chưa công khai hồ sơ hiện ẩn danh.</sub></td>
    <td align="center" valign="top"><img src="docs/readme/dien-thoai.jpg" width="260" alt="Trang Đặt sân trên điện thoại: một sân một lúc, ô 18:00 đang chọn, thanh tóm tắt 90.000 đồng và thanh tab ở đáy"><br><sub><b>Điện thoại</b>: một sân một lúc, thanh tóm tắt ở đáy.</sub></td>
  </tr>
</table>

<sub>Ảnh chụp từ dữ liệu seed demo. Lịch đặt và hai sân đang chơi được tạo thêm qua API bằng tài khoản nhân viên demo. Chụp lại bằng một lệnh: [`e2e/README.md`](e2e/README.md#ảnh-readme).</sub>

## Điểm nhấn kỹ thuật

| Mảng | Đã làm | Bằng chứng |
|---|---|---|
| **Bảo mật** | Kiểm thử bảo mật có hệ thống rồi sửa hết phát hiện: phiên đăng nhập theo từng thiết bị, refresh token xoay vòng có thời gian ân hạn, đổi mật khẩu thu hồi mọi phiên, khoá theo tài khoản khi đoán mật khẩu, CSP và header bảo mật | [Kết quả kiểm thử bảo mật](docs/05-extra/02-remediation/33-ket-qua-kiem-thu-bao-mat.md) · [tổng hợp](docs/05-extra/02-remediation/38-tong-hop-ket-qua-kiem-thu-bao-mat.md) · [phiên theo thiết bị](docs/05-extra/02-remediation/52-ket-qua-phien-da-thiet-bi-b2.md) · [siết thêm](docs/05-extra/02-remediation/68-ket-qua-siet-bao-mat.md) |
| **Tách dịch vụ** | Dịch vụ thi đấu có CSDL riêng; cổng của backend ký lại token ES256 cho từng yêu cầu, quyền cắt theo vai trò; thay đổi khách hàng gửi qua outbox ký HMAC trong cùng giao dịch, không mất sự kiện khi bên kia tắt | [Kế hoạch tích hợp](docs/05-extra/02-remediation/23-ke-hoach-tich-hop-cong-noi-va-su-kien.md) · [kiến trúc dịch vụ](services/competition-service/docs/01-kien-truc.md) |
| **Tiền** | Tiền sân tính theo giao khoảng với giờ cao điểm, chuyển sân giữa chừng cộng dồn đúng; huỷ hoá đơn không xoá lịch sử; webhook ngân hàng đóng khi thiếu cấu hình; VNPay sandbox chỉ ghi nhận tiền qua IPN có chữ ký | [Luồng tiền](docs/05-extra/02-remediation/14-ke-hoach-luong-tien.md) · [VNPay, sao lưu, log](docs/05-extra/02-remediation/58-ket-qua-giai-doan-c.md) |
| **Giờ chi nhánh và nửa đêm** | Mọi câu hỏi "hôm nay", "đã qua chưa" trả lời theo múi giờ chi nhánh, không theo đồng hồ máy chủ; test chạy ở giờ thật cả ban đêm và dò 23:59, 00:30, chơi qua 0h (doanh thu vào ngày sau), khung giờ vắt qua nửa đêm | [Múi giờ chi nhánh](docs/05-extra/02-remediation/02-ke-hoach-branch-timezone.md) · [E5](docs/05-extra/02-remediation/71-ket-qua-e5-test-dat-san-gio-khuya.md) · [E6](docs/05-extra/02-remediation/71-ket-qua-e6-hoi-lich-trong.md) |
| **Kiểm thử** | Unit; tầng bảo mật chạy app thật trên MySQL (IDOR, chéo chi nhánh, phiên); E2E Playwright 6 luồng ở laptop và điện thoại; test giao diện bám response thật của API; k6 | [E2E](docs/05-extra/02-remediation/70-ket-qua-p2-e2e.md) · [CI + coverage](docs/05-extra/02-remediation/70-ket-qua-p3-ci-bao-mat-coverage.md) · [k6](docs/05-extra/02-remediation/46-ket-qua-k6-trang-dat-san.md) · [mục Kiểm thử](#kiểm-thử) |
| **Triển khai và vận hành** | Một container chạy hai tiến trình trên Render, MySQL Aiven qua TLS, reset dữ liệu mỗi đêm; log JSON có `requestId`; Sentry chỉ bật khi cấu hình và lọc dữ liệu cá nhân; sao lưu và khôi phục có manifest | [Hướng dẫn triển khai](docs/DeploymentGuide.md) · [VNPay, sao lưu, log](docs/05-extra/02-remediation/58-ket-qua-giai-doan-c.md) |

## Tài khoản demo

Giống khối "Tài khoản thử nghiệm" trên trang đăng nhập của bản demo.

| Vai trò | Đăng nhập | Mật khẩu |
|---|---|---|
| Quản lý chi nhánh Quận 3 | `manager.q3@badminton.com` | `Manager@123` |
| Quản lý chi nhánh Quận 7 | `manager.q7@badminton.com` | `Manager@123` |
| Nhân viên chi nhánh chính | `employee@badminton.com` | `Employee@123` |
| Nhân viên chi nhánh Quận 3 | `employee.q3@badminton.com` | `Employee@123` |
| Nhân viên chi nhánh Quận 7 | `employee.q7@badminton.com` | `Employee@123` |
| Khách hàng | `0903333333` | `Customer@123` |
| Admin (toàn chuỗi) | `admin@badminton.com` | không công khai trên bản demo |

- Tài khoản demo **không đổi được mật khẩu**, để người xem trước không khoá người xem sau.
- Khách demo **cố ý chưa có điểm trình**: đăng ký giải sẽ dẫn tới phần tự đánh giá trình độ.
- Admin dùng mật khẩu bí mật trên bản demo, để không ai xoá nhân viên hay đổi giá của người xem sau. Chạy trên máy thì seed tạo admin với mật khẩu `Admin@123`.

## Mục lục

1. [Tính năng](#tính-năng)
2. [Kiến trúc](#kiến-trúc)
3. [Công nghệ sử dụng](#công-nghệ-sử-dụng)
4. [Bắt đầu nhanh](#bắt-đầu-nhanh)
5. [Cấu trúc dự án](#cấu-trúc-dự-án)
6. [Tài liệu API](#tài-liệu-api)
7. [Kiểm thử](#kiểm-thử)
8. [Triển khai](#triển-khai)
9. [Tài liệu dự án](#tài-liệu-dự-án)

## Tính năng

| Đối tượng | Làm được gì |
|---|---|
| **Khách hàng** | Xem lịch trống và đặt sân theo giờ (`/dat-san`, có sơ đồ mặt bằng) · mua phụ kiện theo chi nhánh · giỏ hàng, đơn hàng · nhận thông báo về lịch đặt · xem trình độ của mình |
| **Khách vãng lai** | Xem giải đang mở, buổi giao lưu, bảng đấu, tỉ số trực tiếp và bảng xếp hạng tại `/thi-dau`, **không cần đăng nhập** |
| **Nhân viên** | Mở và đóng sân theo thời gian thực · thuê thêm phụ kiện giữa trận · chốt hoá đơn và thanh toán · bán lẻ tại quầy (POS) · nhập hàng, tồn kho · mã giảm giá · khách hàng |
| **Quản lý chi nhánh** | Như nhân viên, thêm quản lý nhân viên, báo cáo doanh thu xuất Excel/PDF; chỉ thấy chi nhánh của mình |
| **Quản trị** | Toàn bộ chi nhánh, chuyển chi nhánh đang xem, cài đặt hệ thống, nhật ký hoạt động |
| **Thi đấu** | Chấm trình và điểm trình đơn/đôi · giải đấu 3 thể thức · buổi giao lưu tự xếp sân · bấm điểm trực tiếp, màn hình TV cập nhật qua SSE |

Bốn vai trò trong hệ thống: `admin`, `branch_manager`, `employee`, `customer`.

## Kiến trúc

### Tổng quan

```text
  Người dùng  (khách · nhân viên · quản lý)
     │  trình duyệt
     ▼
  ┌────────────────────────────────────────┐
  │ Frontend  (React SPA)                  │
  │ giao diện khách, nhân viên, quản trị   │
  └────────────────────────────────────────┘
                      │  HTTP  /api/v1
                      ▼
  ┌────────────────────────────────────────┐
  │ Backend API  (Node.js + Express)       │        ┌────────────────────────────────┐
  │ đặt sân · thanh toán · kho · báo cáo   │  ───▶  │ MySQL                          │
  │ cổng nối sang dịch vụ thi đấu          │        │ badminton_digital_management   │
  └────────────────────────────────────────┘        └────────────────────────────────┘
                      │  cổng nội bộ: token dịch vụ ES256 sống 60 giây
                      ▼
  ┌────────────────────────────────────────┐
  │ competition-service                    │        ┌────────────────────────────────┐
  │ giải đấu · giao lưu · xếp hạng         │  ───▶  │ MySQL                          │
  │ chấm điểm trực tiếp                    │        │ competition_service            │
  └────────────────────────────────────────┘        └────────────────────────────────┘
```

Đọc từ trên xuống: người dùng chỉ làm việc với **Frontend**. Frontend chỉ gọi **Backend**. Backend giữ toàn bộ nghiệp vụ vận hành quán và là **cửa duy nhất** dẫn tới dịch vụ thi đấu. Mỗi dịch vụ có database MySQL riêng.

### Các thành phần

| Thành phần | Vai trò | Cổng khi chạy tay | Xem thêm |
|---|---|---|---|
| [`frontend/`](frontend/) | Giao diện cho khách, nhân viên và quản trị. Không chứa nghiệp vụ, chỉ gọi API | 5173 | [README](frontend/README.md) |
| [`backend/`](backend/) | API chính: đăng nhập và phân quyền, đặt sân, thanh toán, kho, báo cáo, cổng nối sang thi đấu | 5000 | [README](backend/README.md) |
| [`services/competition-service/`](services/competition-service/) | Giải đấu, buổi giao lưu, điểm trình, xếp hạng, chấm điểm trực tiếp. Chạy được một mình, không cần backend | 5100 | [README](services/competition-service/README.md) |
| MySQL | Hai database tách biệt, mỗi dịch vụ một database | 3306 | [Thiết kế CSDL](docs/DatabaseDesign.md) |

### Một yêu cầu đi qua hệ thống thế nào

**Yêu cầu thường** (ví dụ đặt sân): trình duyệt gọi `/api/v1/bookings` kèm JWT → backend kiểm JWT và vai trò, xác định chi nhánh đang thao tác → tầng nghiệp vụ xử lý → ghi vào MySQL → trả JSON `{ success, data, message, errors }`.

**Yêu cầu thi đấu** (ví dụ xem bảng xếp hạng), đi qua cổng nội bộ của backend:

1. Trình duyệt gọi `GET /api/v1/competition/...` kèm JWT của người dùng.
2. Backend kiểm JWT, xác định chi nhánh và giới hạn quyền theo vai trò.
3. Backend chuyển yêu cầu sang dịch vụ thi đấu kèm một **token dịch vụ ES256** ký riêng cho yêu cầu này (sống 60 giây).
4. Dịch vụ thi đấu kiểm chữ ký và quyền của từng route, rồi trả dữ liệu.
5. Backend trả dữ liệu về cho trình duyệt.

### Những quyết định thiết kế đáng biết

| Quyết định | Lý do |
|---|---|
| **Dịch vụ thi đấu có CSDL riêng** | Tách hẳn khỏi nghiệp vụ quán, chạy và kiểm thử được một mình. Hai bên chỉ biết nhau qua hợp đồng API (`openapi/`) và sự kiện (`contracts/events/`) |
| **Cổng ký lại token cho từng yêu cầu** | Dịch vụ thi đấu không bao giờ nhận JWT của người dùng. Quyền trong token bị cắt theo vai trò và không bao giờ có quyền quản trị của dịch vụ |
| **Tắt được hoàn toàn** | Thiếu cấu hình thì `/api/v1/competition` trả 503 và menu "Thi đấu" tự ẩn; cấu hình nửa vời thì máy chủ từ chối khởi động |
| **Đồng bộ dữ liệu khách hàng qua hộp thư sự kiện** | Thay đổi khách hàng được ghi vào bảng `integration_outbox` trong cùng giao dịch, rồi gửi sang dịch vụ thi đấu có ký HMAC; không mất sự kiện khi dịch vụ kia đang tắt |
| **Nhiều chi nhánh, khách hàng dùng chung toàn chuỗi** | Mỗi chi nhánh có sân, nhân viên, kho riêng; một khách (nhận diện theo số điện thoại) dùng được ở mọi chi nhánh |
| **Chặn mặc định** | Chuyển khoản tắt nếu chưa cấu hình ngân hàng và khoá webhook; trang tài liệu API tắt ở production; chính sách mật khẩu và phiên đăng nhập xoay vòng token |

Chi tiết kỹ thuật đầy đủ: [`CLAUDE.md`](CLAUDE.md) (quy ước và các lưu ý khi sửa code), [`docs/Architecture.md`](docs/Architecture.md).

## Công nghệ sử dụng

| Lớp | Công nghệ |
|---|---|
| Frontend | React 18, Vite 5, TailwindCSS 3, React Router 6, Axios, Recharts |
| Backend | Node.js 22, Express 4, Sequelize 6, MySQL 8, JWT, bcrypt, ExcelJS, PDFKit |
| Dịch vụ thi đấu | Node.js 22, Express, Sequelize, JWT ES256 (`jose`), kiểm tra hợp đồng OpenAPI, SSE |
| Kiểm thử | Jest, Supertest, Vitest, Postman/Newman, k6 |
| Triển khai | Docker, Docker Compose, nginx, GitHub Actions, Render, Aiven MySQL |

## Bắt đầu nhanh

Cần **Node.js 22** và **MySQL 8.0 trở lên** (hoặc Docker).

### Cách A: Docker Compose

```bash
cp backend/.env.example backend/.env   # sinh 2 JWT secret khác nhau, mỗi cái từ 32 ký tự (xem comment trong file)
cp docker/.env.example docker/.env     # điền DB_PASSWORD, DB_ROOT_PASSWORD
cd docker
docker compose up -d --build
```

Mở <http://127.0.0.1:8080>. Lần đầu backend chạy đủ migration trước khi nhận request nên mất vài phút. Dịch vụ thi đấu nằm sau profile `competition` và mặc định không chạy; cách bật ở [`docs/DeploymentGuide.md`](docs/DeploymentGuide.md) mục 5.

### Cách B: Chạy từng phần trên máy

```bash
# 1. Backend  →  http://localhost:5000
cd backend
cp .env.example .env      # điền DB_* và hai JWT secret
npm install
npm run migrate           # tạo bảng và các vai trò
npm run seed              # dữ liệu demo (mật khẩu công khai, không dùng cho môi trường thật)
npm run dev

# 2. Frontend  →  http://localhost:5173   (mở terminal khác)
cd frontend
npm install
npm run dev
```

- Frontend không bắt buộc có `.env`: không đặt `VITE_API_BASE_URL` thì nó gọi `/api/v1` qua proxy của Vite.
- Tài khoản seed dùng cho phát triển nằm trong `postman/badminton_local.postman_environment.json`.
- **Vận hành thật thì không seed.** Tạo admin đầu tiên bằng `npm run create-admin` (đọc `ADMIN_EMAIL`, `ADMIN_PASSWORD` từ 12 ký tự và `ADMIN_FULL_NAME` từ biến môi trường).

### Bật phần thi đấu (tuỳ chọn)

```bash
cd backend && npm run competition:keys    # sinh cặp khoá và các secret cho cả hai dịch vụ
```

Chép các khối biến sinh ra vào `backend/.env` và `services/competition-service/.env`, rồi chạy dịch vụ thi đấu theo mục "Chạy một mình (dev)" của [`services/competition-service/README.md`](services/competition-service/README.md).

## Cấu trúc dự án

Bấm vào tên thư mục để mở thư mục, hoặc cột bên phải để đọc tài liệu chi tiết.

| Thư mục | Nội dung | Tài liệu chi tiết |
|---|---|---|
| [`frontend/`](frontend/) | React SPA: giao diện quản trị, nhân viên, khách hàng và khu thi đấu | [`frontend/README.md`](frontend/README.md) |
| [`backend/`](backend/) | Node.js/Express REST API: đa chi nhánh, kho hàng, đặt sân, thanh toán, báo cáo, cổng nối thi đấu | [`backend/README.md`](backend/README.md) |
| ↳ [`backend/src/migrations/`](backend/src/migrations/) và [`backend/src/seeders/`](backend/src/seeders/) | Migration và dữ liệu seed của CSDL chính | [`docs/DatabaseDesign.md`](docs/DatabaseDesign.md) |
| ↳ [`backend/src/integrations/competition/`](backend/src/integrations/competition/) | Cổng nối app chính với dịch vụ thi đấu | [`CLAUDE.md`](CLAUDE.md) |
| [`services/competition-service/`](services/competition-service/) | Dịch vụ thi đấu độc lập: CSDL, test và OpenAPI riêng | [`README`](services/competition-service/README.md) · [`docs/`](services/competition-service/docs/) |
| [`docs/`](docs/) | SRS, Use Case, Database Design, API Design, Architecture, Test Plan, Deployment Guide; `docs/05-extra/` là hồ sơ rà soát và các kế hoạch sửa lỗi đánh số | [Bảng tài liệu](#tài-liệu-dự-án) |
| [`postman/`](postman/) | Postman collection kiểm thử API (149 request, 28 nhóm) | [`postman/README.md`](postman/README.md) |
| [`k6/`](k6/) | Kịch bản load testing (smoke / load / spike) | [`k6/README.md`](k6/README.md) |
| [`docker/`](docker/) | Docker Compose, Dockerfile, cấu hình nginx | [`docs/DeploymentGuide.md`](docs/DeploymentGuide.md) |
| [`.github/workflows/`](.github/workflows/) | CI/CD: [`ci.yml`](.github/workflows/ci.yml) (test và build mỗi lần push/PR), [`demo-reset.yml`](.github/workflows/demo-reset.yml) (đưa DB bản demo về trạng thái ban đầu mỗi đêm) | [Kiểm thử](#kiểm-thử) |
| [`render.yaml`](render.yaml) | Blueprint triển khai bản demo trên Render | [`docs/DeploymentGuide.md`](docs/DeploymentGuide.md) |
| [`WebUI/`](WebUI/), [`assets/`](assets/), [`DataBase/`](DataBase/) | Bản mẫu giao diện tĩnh ban đầu, ảnh gốc, và thư mục giữ chỗ (migration thật nằm ở `backend/src/migrations/`) | |

## Tài liệu API

Chạy backend rồi mở **<http://localhost:5000/api-docs>**: Swagger UI cho **136 operation** của app chính. Bấm **Authorize**, dán token là thử được ngay. Spec thô ở `/api-docs.json`.

- Spec được **sinh từ Postman collection** bằng `npm --prefix backend run docs:build` (không sửa tay) và lệnh này báo lỗi nếu collection lệch với `backend/src/routes/`.
- Trang tài liệu **tắt mặc định ở production**; bật bằng `ENABLE_API_DOCS=true`.
- Dịch vụ thi đấu có spec riêng (**124 operation**) ở `services/competition-service/openapi/`.

## Kiểm thử

| Bộ test | Lệnh | Ghi chú |
|---|---|---|
| Backend (Jest) | `npm --prefix backend test` | Không cần DB |
| Backend, tầng bảo mật | `npm --prefix backend run test:security` | Cần DB đã migrate và seed (đặt `DB_NAME_TEST`, tên có chữ `test`); không nằm trong `npm test` |
| Frontend (Vitest) | `npm --prefix frontend test -- --run` | |
| Dịch vụ thi đấu (Jest) | `npm --prefix services/competition-service test` | Chạy trên MySQL thật, xem lưu ý bên dưới |
| API (Newman) | `npx newman run postman/badminton_api_collection.json -e postman/badminton_local.postman_environment.json` | Cần backend chạy ở `localhost:5000`; mặc định chỉ chạy request đọc |
| E2E (Playwright) | `npm --prefix e2e test` | 6 luồng chính × laptop + điện thoại; cần server giống bản Render chạy sẵn trên DB thử, xem [`e2e/README.md`](e2e/README.md) |
| Chịu tải (k6) | `k6 run k6/smoke.js` · `load_test.js` · `spike_test.js` | Cần [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/); smoke ~2 giây, load ~5 phút (100 VU), spike ~2 phút (200 VU) |

**Lưu ý với bộ test dịch vụ thi đấu:** bộ integration tự dựng rồi xoá database `competition_service_test` và dùng chung nó, nên phải chạy bằng `npm test` (tuần tự, `--runInBand`), không gọi `npx jest` song song. Bộ này ghi rất nhiều vào MySQL nên mất từ vài phút đến khoảng 20 phút tuỳ tốc độ ổ đĩa.

Newman và `k6/load_test.js` mặc định **chỉ đọc**. Xem README của từng thư mục để bật nhóm ghi và các cảnh báo khi đo (rate limit đăng nhập, cache CSDL lạnh).

**CI** (`.github/workflows/ci.yml`, chạy mỗi lần push và PR) gồm sáu job: test backend, **tầng bảo mật backend trên MySQL** (migrate + seed DB mới rồi chạy `test:security`), test dịch vụ thi đấu (kèm `check-boundaries`, trên MySQL), build các image Docker, test và build frontend, và **E2E Playwright** (6 luồng chính trên app giống bản Render; đang ở chế độ chỉ cảnh báo, job đỏ không làm cả lần chạy đỏ).

**Coverage** — mỗi job test in bảng coverage vào trang tóm tắt của lần chạy. Coverage được tính trên **mọi** file trong `src/`, kể cả file chưa có test, và không đặt ngưỡng chặn. Số đo ngày 28/11/2026:

| Bộ | Dòng | Hàm | Nhánh |
|---|---:|---:|---:|
| Backend · `npm test` (unit, 1 118 test) | 48,8% | 46,8% | 42,9% |
| Backend · `test:security` (app thật + MySQL, 319 test) | 61,7% | 57,9% | 43,8% |
| Frontend · Vitest (731 test) | 30,5% | 50,3% | 84,7% |

Coverage frontend thấp vì Vitest chủ yếu kiểm các hàm logic thuần trong `lib/` và `utils/`; giao diện được kiểm bằng cách bấm thật trên Chrome (các báo cáo trong `docs/05-extra/02-remediation/`). Chạy trên máy: `npm --prefix backend test -- --coverage`, `npm --prefix frontend test -- --run --coverage`.

## Triển khai

| Đường | Dùng khi | Cách làm |
|---|---|---|
| **Render + Aiven** | Bản demo công khai | Một web service dựng từ `docker/app.Dockerfile` (backend phục vụ luôn bản build frontend, cùng một origin); dịch vụ thi đấu chạy trong cùng container; MySQL của Aiven qua TLS. Blueprint ở `render.yaml` |
| **Docker Compose** | Tự host trên máy hoặc VPS | Xem [Bắt đầu nhanh](#cách-a-docker-compose) và mục 5 của hướng dẫn triển khai |

`demo-reset.yml` chạy lúc 03:00 giờ Việt Nam mỗi đêm để xoá và seed lại dữ liệu bản demo. Hướng dẫn từng bước, biến môi trường, sao lưu và rollback: [`docs/DeploymentGuide.md`](docs/DeploymentGuide.md).

## Tài liệu dự án

| Tài liệu | Đường dẫn |
|---|---|
| Đặc tả yêu cầu (SRS) | [`docs/SRS.md`](docs/SRS.md) |
| Đặc tả Use Case | [`docs/UseCase.md`](docs/UseCase.md) |
| Thiết kế CSDL và ERD | [`docs/DatabaseDesign.md`](docs/DatabaseDesign.md) |
| Thiết kế API | [`docs/APIDesign.md`](docs/APIDesign.md) |
| Kiến trúc hệ thống | [`docs/Architecture.md`](docs/Architecture.md) |
| Kế hoạch kiểm thử | [`docs/TestPlan.md`](docs/TestPlan.md) |
| Hướng dẫn triển khai | [`docs/DeploymentGuide.md`](docs/DeploymentGuide.md) |
| Rà soát và các kế hoạch sửa lỗi đánh số | [`docs/05-extra/`](docs/05-extra/README.md) |
| Thiết kế dịch vụ thi đấu | [`services/competition-service/docs/`](services/competition-service/docs) |
| Quy ước kiến trúc cho người đóng góp | [`CLAUDE.md`](CLAUDE.md) |

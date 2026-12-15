# 79 — Kết quả sửa nhóm P0 UX/UI (4 đợt)

Ngày: 2026-12-15 · Nhánh `ke-hoach-79-sua-p0-uxui`, tách từ `backup/main-truoc-giai-doan-a` @ `d4a14fc`.
**Chưa gộp**: chờ chủ dự án duyệt. Chỉ sửa giao diện. **Không đổi backend, API hay migration.**

| Commit | Nội dung |
|---|---|
| `762787d` | Báo cáo 78 và kế hoạch 79 |
| `043f431` | Đợt 1: trang chủ, thanh tóm tắt `/dat-san` |
| `8432aed` | Đợt 2: bộ nhãn dùng chung, hộp thoại quản trị |
| `7f42a56`, `74d3916` | Đợt 3: đặt sân phía nhân viên |
| `728cefe` | Đợt 4: đóng sân và tính tiền |

## Cách thử

- Môi trường riêng: DB `bd_ux78_test` và `cs_ux78_test`, backend :5078, competition :5178, web :5278 chạy đúng nhánh này.
  Không đụng DB dev.
- Frontend: `npm test` **798/798 qua** (thêm 5 file test mới: `homeContent`, `displayLabels`, `UIComponents`,
  `bookingFilters`, `checkoutMath`). `npm run build` qua. ESLint không có lỗi; các cảnh báo `exhaustive-deps`
  cùng loại với mã cũ.
- Đi thật bằng Chrome (CDP), bấm và gõ như người dùng, trên laptop 1366×768 và điện thoại 390×844.
- Chạy lại bộ đo tự động của báo cáo 78 cho khách vãng lai và nhân viên (54 lượt đo), so với số đo trước khi sửa.

## Đợt 1 — Trang chủ và thanh tóm tắt đặt sân

- Trang chủ đã bỏ hết các câu sai sự thật và tiếng Anh:
  - "8 COURTS OPEN RIGHT NOW", BWF, 1200 Lux, "sub-second";
  - "coaching", "protects your payment";
  - 3 thẻ sân dựng sẵn (VIP suite, phòng camera, sao 4,9), "BOOK NOW", FAQ tiếng Anh.

  Thay vào đó, các số lấy từ `/public/courts`:
  - dòng đầu trang: "4 sân nhận đặt · mở cửa 05:00–23:00 hằng ngày";
  - mỗi sân thật một thẻ, ghi giá giờ thường và giờ cao điểm;
  - bảng giá chỉ hiện ô VIP khi chi nhánh có sân VIP.

  Phần hỏi đáp khớp quy tắc backend: đặt trước 14 ngày, mỗi lượt tối đa 3 giờ, huỷ khi lịch còn chờ hoặc đã xác nhận,
  thanh toán tại quầy. Các thẻ tiện ích và dịch vụ chỉ nói đến thứ có thật (thuê vợt, cầu, nước suối đều có trong seed),
  mỗi thẻ một câu riêng.
- Đo tự động: **số từ tiếng Anh trên trang chủ giảm từ 25 xuống 0**; chữ dưới 12 px giảm từ 14 xuống 10 (laptop) và từ 19 xuống 15 (điện thoại).
  Có test quét mã nguồn, nên nếu ai đưa lại các câu trên thì test sẽ báo đỏ.
- Tab dưới điện thoại: đổi "Profile" thành "Tài khoản", thứ tự tab giờ giống menu laptop (Trang chủ · Đặt sân · Cửa hàng · Thi đấu).
- `/dat-san` trên laptop:
  - thanh tóm tắt nằm **trên** lưới và không dính đáy màn hình;
  - ô chi nhánh và dải ngày chung một hàng; dưới ô chi nhánh chỉ ghi địa chỉ;
  - chú thích màu và dòng hướng dẫn chung một hàng, nằm trước lưới.

  Đo ở 1366×768: chọn một ô ở từng sân trong 4 sân, ô đó đều **nằm trong màn đầu và không bị phần tử nào che**
  (kiểm bằng `elementFromPoint`). Trước khi sửa thì ô bị thanh tóm tắt che. (ảnh 03)
  Trên điện thoại vẫn giữ thanh cố định ở đáy như cũ.

## Đợt 2 — Nhãn hiển thị và hộp thoại quản trị

- Thêm `utils/displayLabels.js`, chuyển mã máy thành chữ:
  - trạng thái lịch: cùng chữ với trang "Lịch đặt của tôi" của khách;
  - hạng khách: `NORMAL` thành "Thường";
  - vai trò: `employee` thành "Nhân viên";
  - **mọi mã hành động mà backend đang ghi** (test liệt kê đủ từng mã), ví dụ `auth.login_succeeded` thành "Đăng nhập thành công";
  - loại đối tượng, ví dụ "Lịch đặt #12";
  - ngày dạng `T3 15/12/2026`, giờ bỏ giây, tiền dạng `60.000đ` (trước đây có `₫0`, `₫60K`).

  Đã áp vào các trang: đặt sân của nhân viên, Lịch đặt của tôi, Khách hàng, Nhật ký hệ thống, Nhật ký hoạt động.
  Thiết bị `node` hoặc `curl` giờ ghi "Không phải trình duyệt". (ảnh 05)
- `Modal` dùng chung: giữ nguyên các props cũ nên 9 trang đang dùng không phải sửa. Thử trên Chrome thật:
  - hộp được dựng ra `body`, lớp phủ che kín màn hình (ảnh 04);
  - có `role="dialog"`, `aria-modal`, tiêu đề được gắn nhãn;
  - mở hộp thì focus vào ô nhập đầu tiên, bấm Tab 10 lần vẫn ở trong hộp;
  - Esc đóng hộp, focus quay về nút "+ Thêm khách hàng";
  - nền bị khoá cuộn khi hộp mở, đóng hộp thì cuộn lại được;
  - nút ✕ có tên "Đóng" và rộng 44×44 px;
  - khi đang gửi dữ liệu (prop `busy`) thì Esc và ✕ không đóng hộp; đã áp cho hộp mở sân, đóng sân và lưu lịch.

## Đợt 3 — Đặt sân phía nhân viên

- **Tab "Lịch ngày"** thay cho khung chữ "Lịch tuần" chưa làm (ảnh 07). Tab này dùng lại lưới của `/dat-san`
  (`GET /public/availability/day`, chỉ trả trạng thái từng ô, không có dữ liệu khách), có nút ngày trước/sau và "Hôm nay".
  Nhân viên chạm một ô trống, chạm thêm ô để kéo dài (không giới hạn 3 giờ), rồi bấm "Tạo lịch cho khung này":
  form mở ra đã điền sẵn sân, ngày và giờ. Đã thử: chọn Sân số 2 lúc 19:00–21:00 thì form hiện đúng sân 2, ngày 15/12, 19:00–21:00.
- **Bộ lọc danh sách** (ảnh 06):
  - lọc theo ngày, mặc định là **hôm nay**, có nút "Hôm nay" và "Mọi ngày";
  - lọc theo trạng thái và theo sân;
  - xem một ngày thì xếp theo giờ chơi; xem mọi ngày thì mới nhất lên đầu;
  - bộ lọc nằm trên thanh địa chỉ nên tải lại trang không mất;
  - trang trống ghi "Không có lịch nào khớp bộ lọc ở chi nhánh này" kèm nút "Xoá bộ lọc" và "+ Tạo lịch đặt".
- **Tìm theo SĐT hoặc tên** chỉ trong ngày đang xem, lọc ngay trên trình duyệt. Lý do: chưa được phép thêm tham số API.
  Trang tải cả ngày (tối đa 100 lịch); nếu một ngày có hơn 100 lịch thì trang báo rõ.
  Đã thử: tạo lịch "Trần Thử Lọc 0977111222" từ lưới, tìm "0977" thì ra đúng 1 lịch. Tìm theo tên không cần gõ dấu.
- **Form tạo/đổi lịch có dải giờ trống** của sân đang chọn (ảnh 08): chạm để chọn giờ, chạm thêm ô sau để kéo dài.
  Vẫn gõ giờ tay được, và server vẫn là nơi kiểm tra cuối cùng.
- Thẻ lịch không còn emoji, các nút "Đổi lịch / Duyệt / Huỷ" cao 44 px trên điện thoại.
  Tiêu đề trang đã bỏ dòng tiếng Anh "Booking Management".
- Thay đổi so với kế hoạch: chưa làm "bấm ô đã kín để mở danh sách", vì ô kín bị khoá trong lưới dùng chung.
  Thay vào đó có nút "Xem danh sách lịch ngày này".

## Đợt 4 — Đóng sân và tính tiền

Backend đã hỗ trợ sẵn các phần này, nên đợt 4 chỉ sửa giao diện.

- **Phương thức thanh toán**:
  - chọn Tiền mặt hoặc Chuyển khoản;
  - chuyển khoản chỉ bấm được khi chi nhánh đã bật (cùng cách màn bán lẻ kiểm tra), nếu chưa bật thì ghi rõ lý do;
  - hoá đơn chuyển khoản hiện mã QR do server trả về.
- **Giảm giá**: theo số tiền (đ) hoặc %, cách tính giống hệt `resolveManualDiscount` của backend (có test), bắt buộc ghi lý do.
  Đã thử ba trường hợp:
  - giảm 10% có ghi lý do: 75.000đ còn 67.500đ, hoá đơn ghi -7.500đ;
  - có giảm nhưng thiếu lý do: hộp báo "Giảm giá cần ghi lý do." và không gửi lên server;
  - nhân viên giảm 50%: server từ chối và hộp hiện đúng câu "Nhân viên chỉ được giảm tay tối đa 10% (2.500đ)…" (ảnh 09).
- **Tiền khách đưa**:
  - ô "Khách đưa" kèm các nút tiền nhanh: "Đúng số", rồi các mức làm tròn lên theo tờ 50k/100k/200k/500k;
  - dòng "Tiền thối" tính sẵn, hoặc báo "Khách đưa thiếu …";
  - phần này chỉ để thu ngân đọc, không gửi lên server.

  Đã thử: khách đưa 200.000đ, máy báo thối 132.500đ.
- Nút xác nhận ghi đúng số cần thu: "Đã thu 67.500đ · chốt hoá đơn".
- **Hoá đơn** ghi phương thức và tiền thối, có nút "In hoá đơn" in khổ 80 mm bằng `@media print`.
  Đã kiểm bằng chế độ giả lập in (ảnh 10, 11).
- **Tạm tính khi sân đang chơi**: nút "Xem tạm tính" lấy đúng số mà hộp đóng sân dùng.
  Đã thử: hiện "Tới giờ này: 50.000đ — sân 0đ + phụ kiện 50.000đ".
- Nút "Đóng sân & tính tiền" đổi từ màu đỏ (màu của nút nguy hiểm) sang màu nút chính.
- Trên điện thoại: hộp tính tiền cuộn được bên trong, không tràn ngang (ảnh 12).

## Số đo trước và sau (bộ đo của báo cáo 78)

| Trang | Chỉ số | Trước | Sau |
|---|---|---|---|
| Trang chủ (4 cấu hình) | Từ tiếng Anh | 25 | **0** |
| Trang chủ laptop / điện thoại | Chữ < 12 px | 14 / 19 | 10 / 15 |
| `/bookings` laptop | Vùng chạm nhỏ | 3 | **0** |
| `/bookings` laptop sáng | Chữ thiếu tương phản | 27 | 23 |
| `/courts` laptop tối | Chữ thiếu tương phản | 18 | 15 |
| Mọi trang đã sửa | Tràn ngang | 0 | 0 |

Vùng chạm nhỏ trên `/customers` tăng từ 9 lên 21. Lý do là DB thử có thêm khách (do các lượt thử tạo ra),
mỗi hàng có 3 nút emoji 16 px. Đây là lỗi P1 cũ, mình không sửa ở kế hoạch này.

## Chưa làm, hoặc còn lại

- **Chưa thử chuyển khoản thật**: môi trường thử chưa cấu hình tài khoản nhận tiền nên nút bị khoá.
  Đường đi của QR giống hệt màn bán lẻ đã chạy thật trước đây.
- **Chưa in ra máy in thật**: mới kiểm bằng giả lập `print` của Chrome.
- Khung báo lỗi trong hộp đóng sân luôn kèm link "Tính lại". Với lỗi do giảm giá vượt mức, link này không giúp gì:
  thu ngân chỉ cần sửa số giảm. Đây là lỗi nhỏ, chưa sửa.
- Tạm tính hiện "0đ" khi vừa mở sân (chưa đủ một phút). Số này đúng theo cách server tính.
- Toàn bộ nhóm P1 của báo cáo 78 chưa làm: thống nhất hệ thiết kế, icon SVG, menu quản trị, trang 404, tiêu đề tab,
  dòng tiếng Anh trên tiêu đề các trang quản trị khác…
- Dữ liệu thử phát sinh trong DB `bd_ux78_test`:
  - lịch đặt "Trần Thử Lọc";
  - hoá đơn BD-1-00000010 và BD-1-00000011;
  - một sân đang mở cho "Khách Thử Vượt Mức".

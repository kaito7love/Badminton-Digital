# Tài liệu nghiệp vụ cho trợ lý vận hành

Nguồn: `docs/04-workflows/WF-Employee.md`, `WF-Admin.md`, đối chiếu với code ngày 01/12/2026 (kế hoạch 77).
Mỗi mục `## ` là một đơn vị tra cứu của công cụ `huong_dan_nghiep_vu`. Tên trang dùng đúng tên trên menu trái.
Vai trò: **nhân viên** (`employee`), **quản lý chi nhánh** (`branch_manager`), **admin**.

## Mở sân cho khách đến thẳng (walk-in)
- Vào **Quản Lý Sân**, chọn một sân đang **Trống**, bấm **Mở sân**.
- Gán khách nếu muốn: tìm theo số điện thoại hoặc tên. Danh sách khách dùng chung cả chuỗi, không riêng chi nhánh.
- Không gán thì là khách vãng lai. Có nhập số điện thoại thì hệ thống tự nối vào hồ sơ cũ cùng số. Số điện thoại sai định dạng (ví dụ `123`, `abc`) bị từ chối; để trống được.
- Mở xong, sân chuyển sang **Đang chơi** và bắt đầu tính giờ.
- Một sân không bao giờ có hai phiên cùng mở, kể cả khi hai máy bấm cùng lúc.
- Giờ mở cửa (mặc định 05:00–23:00) chỉ áp dụng cho **đặt lịch**; quầy vẫn mở sân cho khách đến thẳng ngoài khung này.

## Mở sân từ lịch đặt
- Giao diện hiện **chưa có nút** mở sân thẳng từ một lịch đặt. Cách làm: mở sân như khách đến thẳng rồi gán đúng khách.
- (Phía hệ thống đã hỗ trợ: lịch phải là của hôm nay; mở sớm hơn 60 phút hoặc sau giờ kết thúc thì phải xác nhận lại.)

## Gọi thêm đồ cho sân đang chơi (cầu, nước, thuê vợt)
- Ở sân đang chơi, bấm **Gọi thêm**, chọn món và số lượng.
- Hệ thống trừ tồn kho của **chi nhánh đang làm việc**. Không đủ hàng thì báo "Không đủ tồn kho tại chi nhánh này" kèm số còn lại.
- Tiền các món gọi thêm cộng vào hoá đơn khi đóng sân.

## Chuyển sân cho khách đang chơi
- Ở sân đang chơi, bấm **Chuyển sân**, chọn sân đích. Sân đích phải đang **Trống**.
- Phiên chơi chuyển sang sân mới; sân cũ về Trống.
- Tiền đoạn đã chơi ở sân cũ được **chốt lại theo giá của sân cũ**; đoạn sau tính theo giá sân mới. Khi đóng sân, hoá đơn cộng cả hai đoạn.

## Đóng sân và tính tiền sân
- Ở sân đang chơi, bấm **Đóng sân**. Hệ thống ghi giờ kết thúc và tính tiền tự động.
- Tiền sân = phần thời gian rơi vào **khung giờ cao điểm** × giá cao điểm + phần còn lại × giá giờ thường, theo **giờ của chi nhánh**, cộng tiền các đoạn đã chơi trước khi chuyển sân.
- Làm tròn về bội số **1.000 đ** một lần ở cuối.
- Tiền đồ gọi thêm = tổng các món đã gọi.
- Sau đó sang bước thanh toán.

## Thanh toán tại quầy
- Màn thanh toán hiện tiền sân, tiền đồ gọi thêm, tổng trước giảm giá.
- Chọn **Tiền mặt**: thu tiền rồi xác nhận; thanh toán ghi nhận **ngay**, tổng chi tiêu và hạng hội viên của khách được cộng ngay.
- Chọn **Chuyển khoản**: chỉ có khi quán đã cấu hình tài khoản ngân hàng. Màn hình hiện mã VietQR; thanh toán ở trạng thái chờ cho tới khi ngân hàng báo về. **Không có nút "đã nhận tiền" thủ công** cho chuyển khoản.
- Chưa cấu hình ngân hàng thì chọn chuyển khoản sẽ bị từ chối.
- Hoá đơn in hoặc xuất PDF được.

## Giảm giá tay
- Nhập số tiền hoặc phần trăm, **bắt buộc ghi lý do**.
- **Nhân viên** bị giới hạn mức giảm (mặc định **10%** số còn phải trả; admin chỉnh ở **Cài Đặt**). Vượt mức thì hệ thống chặn — cần quản lý chi nhánh hoặc admin làm.
- Quản lý chi nhánh và admin không bị giới hạn này.
- **Mã giảm giá** chỉ dùng cho bán lẻ và đơn online, **không dùng cho tiền sân**.
- Mọi lần giảm giá tay được ghi nhật ký hoạt động.

## Huỷ hoá đơn đã thanh toán (void)
- Chỉ **quản lý chi nhánh** và **admin** làm được; nhân viên không có quyền.
- Mở hoá đơn đã thanh toán → **Huỷ hoá đơn** → nhập **lý do** (bắt buộc) → xác nhận.
- Kết quả: hoá đơn thành "đã huỷ", thanh toán thành "đã hoàn", trừ lại tổng chi tiêu của khách, hàng bán lẻ của đơn được trả về kho, có ghi nhật ký.
- Lịch đặt liên quan **vẫn giữ "đã chơi xong"** (khách đã chơi thật); không có trạng thái "đã hoàn tiền" cho lịch đặt.
- Chỉ huỷ trọn hoá đơn, không hoàn từng dòng. **Tiền trả lại cho khách do quầy làm thủ công**; hệ thống không tự hoàn tiền qua ngân hàng hay cổng thanh toán.
- Hoá đơn chưa thanh toán thì không huỷ kiểu này được; hoá đơn đã huỷ rồi thì báo trùng.

## Tạo lịch đặt sân cho khách
- Vào **Đặt Sân**, tạo lịch mới. Nhập số điện thoại khách: màn hình tra số trước khi lưu và gợi ý hồ sơ trùng.
- Chọn sân, ngày, khung giờ. Hệ thống kiểm tra: sân đang hoạt động, giờ chưa qua, nằm trong giờ mở cửa, không trùng lịch khác.
- Lịch mới ở trạng thái **Chờ xác nhận** (kể cả khi nhân viên tạo).
- Nhân viên **không** bị giới hạn của khách (đặt trước tối đa 14 ngày, tối đa 3 giờ một lịch, tối đa 5 lịch giữ cùng lúc).
- Lịch do **nhân viên tạo không bao giờ tự huỷ**.

## Xác nhận, sửa, huỷ lịch đặt
- **Xác nhận**: chuyển Chờ xác nhận → Đã xác nhận. Khách có tài khoản nhận thông báo.
- **Sửa**: chỉ đổi được sân, ngày, giờ. Khách có tài khoản được báo nếu sân/ngày/giờ thật sự đổi.
- **Huỷ**: khách có tài khoản được báo (trừ khi chính khách tự huỷ).
- Danh sách lịch tự tải lại khi máy khác đổi lịch; không tải lại khi đang mở form.

## Lịch khách tự đặt bị tự huỷ (giữ chỗ)
- Lịch **khách tự đặt** mà chưa được xác nhận sẽ **tự huỷ** theo chính sách giữ chỗ: mặc định sau **24 giờ**, nhưng không muộn hơn **60 phút trước giờ bắt đầu**, và không sớm hơn 15 phút sau khi đặt.
- Một khách giữ tối đa **5** lịch chưa chơi cùng lúc (mặc định).
- Lịch tự huỷ hiện "Đã huỷ"; khách có tài khoản nhận thông báo lịch đã bị huỷ vì quá hạn xác nhận.
- Vì vậy nên **xác nhận lịch kịp thời**. Admin chỉnh các con số này ở **Cài Đặt**.

## Bán lẻ tại quầy (POS)
- Vào **Bán Lẻ**, tab **Bán hàng**: chọn sản phẩm (vợt, áo, quần…) thêm vào giỏ.
- Tồn kho bị trừ **ngay khi thêm vào giỏ**, không đợi thanh toán.
- Áp mã giảm giá (có xem trước mức giảm) hoặc giảm giá tay (kèm lý do, chịu mức giới hạn), chọn phương thức rồi thanh toán.
- **Huỷ giỏ** trả hàng về kho và huỷ đơn. Đơn bỏ dở quá **6 giờ** tự huỷ và trả kho.
- Bán lẻ độc lập với thuê sân: không cần mở sân.
- Nhân viên không sửa được danh mục sản phẩm (chỉ quản lý chi nhánh và admin).

## Đơn online của khách nhận tại quầy
- Khách đặt online chọn **tiền mặt**: hàng đã được giữ. Nhân viên nhận thông báo "Đơn hàng online mới" → **Bán Lẻ** → tab **Đơn online**.
- Khách tới nhận và trả tiền: bấm **"Khách đã nhận – thu tiền"**, xác nhận số tiền → có hoá đơn.
- Khách không tới: bấm **Huỷ đơn**, **bắt buộc ghi lý do** (khách không thấy lý do). Hàng về kho, mã giảm giá được trả lại, khách có tài khoản nhận thông báo.
- Đơn **chuyển khoản / VNPay** không cần nhân viên: tiền về thì đơn tự thành đã trả; quá **30 phút** chưa trả thì tự huỷ và trả kho. Tab này không có nút thu tay cho các đơn đó, nhưng huỷ được.
- Tiền về **sau khi** đơn đã huỷ: hệ thống từ chối và ghi nhật ký hoạt động; quầy hoàn tiền thủ công cho khách.

## Nhập hàng và điều chỉnh kho
- Vào **Dịch Vụ & Kho**, tab **Nhập kho**: tạo phiếu nhập, chọn nhà cung cấp (tuỳ chọn), thêm các dòng (món, số lượng, đơn giá). Hệ thống cộng vào tồn kho chi nhánh và tính lại **giá vốn bình quân**.
- Một phiếu nhập có thể trộn cả đồ dịch vụ tại sân và hàng bán lẻ.
- Tab **Lịch sử kho** xem mọi biến động; nút **Điều chỉnh kho** dùng khi hàng hỏng, thất lạc, kiểm kê lệch — **bắt buộc ghi lý do**.
- Sản phẩm mới tạo luôn có tồn kho = 0; không sửa tồn kho trực tiếp ở danh mục.
- Nhân viên cũng nhập kho và điều chỉnh kho được.
- Mỗi món có **ngưỡng báo hết**; chạm ngưỡng thì Dashboard báo "sắp hết".

## Khách hàng và gộp hồ sơ
- **Khách Hàng**: tìm theo tên hoặc số điện thoại trên **toàn chuỗi**; thêm, sửa khách; xem lịch sử chơi và tổng chi tiêu gộp mọi chi nhánh.
- Nhân viên **không xoá** được khách (chỉ admin).
- **Gộp hồ sơ**: khách tự đăng ký trên web bằng số đã từng chơi tại quầy thì hệ thống **không tự gộp**. Hồ sơ tại quầy được đánh dấu "có tài khoản chờ gộp". Nhân viên **xác minh đúng người, đúng số** rồi bấm **Gộp vào tài khoản**: lịch sử chơi, lịch đặt, đơn hàng chuyển sang tài khoản; tổng chi tiêu và hạng tính lại; có ghi nhật ký.

## Báo cáo và Dashboard
- **Dashboard** và **Báo Cáo** chỉ dành cho quản lý chi nhánh và admin.
- Dashboard: doanh thu hôm nay, số sân đang chơi, tỷ lệ sân đang chơi, số món sắp hết.
- Báo cáo doanh thu theo nguồn: tiền sân, đồ gọi kèm, bán hàng, lệ phí thi đấu, giảm giá; dữ liệu theo nguồn có từ 16/08/2026.
- Đối chiếu nhập–bán–tồn: phát hiện chỗ kho đã trừ mà chưa có hoá đơn.
- Xuất Excel hoặc PDF ở trang Báo Cáo.
- Quản lý chi nhánh chỉ xem được chi nhánh của mình; admin xem mọi chi nhánh và so sánh cả chuỗi.

## Chi nhánh và quyền theo vai trò
- **Nhân viên** và **quản lý chi nhánh** luôn bị khoá vào đúng chi nhánh của mình; xem chi nhánh khác sẽ bị từ chối.
- **Admin** có bộ chuyển chi nhánh ở đầu trang; chọn chi nhánh nào thì mọi số liệu là của chi nhánh đó.
- Quản lý chi nhánh làm được mọi việc của nhân viên, cộng thêm: thêm/sửa sân, quản lý tài khoản nhân viên của chi nhánh, xem Dashboard/Báo Cáo/Nhật Ký Hoạt Động, huỷ hoá đơn, sửa danh mục sản phẩm, tạo mã giảm giá, tạo và chốt giải đấu.
- Chỉ admin: **Cài Đặt**, **Nhật Ký Hệ Thống**, xoá khách hàng, quản lý nhà cung cấp.

## Quản lý sân (thêm, sửa, bảo trì)
- Quản lý chi nhánh và admin: thêm sân, sửa tên/giá/ghi chú, xoá sân (chỉ khi sân trống).
- **Bảo trì**: đưa sân khỏi trạng thái hoạt động chỉ được khi sân **không có phiên đang mở** và **không còn lịch đặt sắp tới**.
- **Sơ Đồ Mặt Bằng**: kéo thả sân lên khung, lưu lại; khách thấy ở trang đặt sân.

## Cài đặt (chỉ admin)
- **Giờ mở cửa** nhận đặt sân (mặc định 05:00–23:00) và **khung giờ cao điểm**; khung cao điểm phải nằm trong giờ mở cửa.
- **Chính sách giữ chỗ**: số lịch một khách được giữ, thời hạn tự huỷ lịch chưa xác nhận.
- **Thông báo**: có gửi thêm email cho khách hay không.
- **Giảm giá tay tối đa của nhân viên** (mặc định 10%).
- Giá sân sửa ở **Quản Lý Sân**; giá đồ dịch vụ sửa ở **Dịch Vụ & Kho**.

## Nhật ký hoạt động
- **Nhật Ký Hoạt Động** (quản lý chi nhánh và admin): lọc theo hành động, loại đối tượng, khoảng ngày.
- Ghi các việc nhạy cảm: mở/đóng sân, huỷ hoặc tự huỷ lịch, giảm giá tay, thanh toán, tiền về bị từ chối (kèm số tiền), gộp hồ sơ khách, huỷ hoá đơn, huỷ đơn bán lẻ.

## Vận hành thi đấu
- Menu **Thi Đấu** chỉ hiện khi dịch vụ thi đấu đang bật.
- **Nhân viên**: xem giải, điểm danh, bốc thăm tại sân, gọi trận ra sân, bấm điểm trực tiếp, mở màn hình TV, xác nhận điểm trình tạm của người chơi chưa có tài khoản.
- **Quản lý chi nhánh và admin**: thêm việc tạo giải, chốt giải, chấm trình và chỉnh điểm trình.
- **Lệ phí online**: khách đăng ký giải có lệ phí được giữ chỗ **15 phút** để thanh toán; xem ở **Lệ Phí Online**.

## Thông báo cho nhân viên
- Trang **Thông Báo** gom các việc nhân viên cần xử lý, ví dụ "Đơn hàng online mới".
- Màn **Quản Lý Sân** và **Đặt Sân** tự cập nhật khi máy khác thay đổi; mất kết nối thì tự nối lại.

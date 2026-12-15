# Luật thi đấu cho trợ lý của khách

Nguồn: code của `services/competition-service` và trang `/thi-dau` (kế hoạch 27, 59–61), đối chiếu ngày 01/12/2026 (kế hoạch 77, đợt 2).
Mỗi mục `## ` là một đơn vị tra cứu của công cụ `luat_thi_dau`. Tên trang dùng đúng đường dẫn của web.

## Xem giải đấu và buổi giao lưu
- Trang **Thi đấu** (`/thi-dau`) liệt kê giải đấu và buổi giao lưu của sân; xem **không cần đăng nhập**.
- Mỗi giải có trang riêng: thể thức, lịch, sơ đồ thi đấu, bảng xếp hạng của giải. Mỗi buổi giao lưu có trang riêng: ai đã đăng ký, bảng trận đang đánh.
- Muốn **đăng ký** thì phải đăng nhập bằng tài khoản khách.

## Đăng ký giải đấu online
- Vào trang của giải đang **nhận đăng ký**, bấm **Đăng ký**. Đăng ký online là **tự động**, không cần nhân viên duyệt.
- Giải đánh đơn, hoặc đánh đôi **ghép ngẫu nhiên**: đăng ký từng người, không chọn đồng đội.
- Giải đánh đôi **cặp cố định**: đăng ký **mình và một đồng đội** trong cùng một lần (xem mục đồng đội).
- Giải đã hết chỗ thì vào **danh sách chờ**; có người rút hoặc hết hạn giữ chỗ thì người chờ đầu tiên được đôn lên.
- Xem giải mình đã đăng ký ở **Giải của tôi** (`/my-tournaments`).

## Vì sao không đăng ký được: chưa có điểm trình
- Muốn đăng ký giải, người chơi phải **có điểm trình ở đúng nội dung** của giải (đơn hoặc đôi). Chưa có thì hệ thống báo cần chấm trình.
- Cách làm: vào **Điểm trình của tôi** → **Tự chấm trình** (`/my-rating/assess`), trả lời vài câu, mất vài phút. Điểm tự chấm là điểm **tạm**, nhân viên xác nhận lại ở quầy.
- Đồng đội chưa có điểm cũng làm cả cặp không đăng ký được.

## Vì sao không đăng ký được: điều kiện của giải
- **Giới tính**: giải nam chỉ cho nam, giải nữ chỉ cho nữ; giải **nam nữ** cần hồ sơ đã khai giới tính (sửa ở `/my-rating/profile`).
- **Điểm trình**: giải có thể giới hạn điểm xét từ mức tối thiểu đến tối đa. Điểm nằm ngoài khoảng thì không đăng ký được; cần xét lại điểm thì hỏi nhân viên ở quầy.
- Giải **đã bốc thăm**, đang đánh hoặc đã kết thúc thì không nhận đăng ký nữa.
- Hồ sơ người chơi không còn hoạt động cũng không đăng ký được — liên hệ quầy.

## Đăng ký kèm đồng đội (đôi cặp cố định)
- Chọn đồng đội **đã có trong hệ thống** (tìm theo tên), hoặc nhập **người mới**: họ tên, số điện thoại, giới tính, trình độ ước lượng.
- Đồng đội mới thành hồ sơ **khách mời**: ẩn với người ngoài, số điện thoại chỉ nhân viên thấy, điểm là điểm tạm — nhân viên xác nhận ở quầy.
- Mỗi tài khoản thêm tối đa **5 đồng đội mới trong 24 giờ**; hơn nữa thì nhờ nhân viên thêm ở quầy. Một số điện thoại chỉ ứng với một hồ sơ.
- Một người không thể tự đứng cặp với chính mình.

## Lệ phí và giữ chỗ 15 phút
- Lệ phí tính **theo người**: giải đôi đăng ký cả cặp thì trả 2 × lệ phí. Giải **miễn phí** thì đăng ký xong là có chỗ.
- Giải **có lệ phí**: đăng ký xong được **giữ chỗ 15 phút** để thanh toán online (VNPay). Trả trong hạn thì chỗ được xác nhận; quá 15 phút chưa trả thì chỗ bị nhả và người trong danh sách chờ được đôn lên.
- Nếu thanh toán online **chưa bật**, hệ thống báo không thanh toán online được: đăng ký tại quầy, nhân viên thu tiền mặt.
- Hệ thống **không tự hoàn tiền** qua cổng thanh toán; cần hoàn tiền thì liên hệ quầy.

## Rút đăng ký giải
- Rút được **trước khi giải bốc thăm**, ngay trên trang của giải. Đang giữ chỗ chờ thanh toán mà rút thì chỗ được nhả luôn.
- **Sau khi bốc thăm** thì không tự rút được nữa — liên hệ nhân viên nếu không thể tham gia.

## Buổi giao lưu
- Buổi giao lưu là buổi đánh vui, hệ thống tự ghép cặp cân bằng theo điểm trình; có buổi tính điểm trình, có buổi không.
- Đăng ký online trên trang của buổi để **giữ chỗ**. Buổi có giới hạn số người thì khi hết chỗ sẽ vào **danh sách chờ**; có người huỷ hoặc buổi tăng chỗ thì người chờ được đôn lên.
- Huỷ đăng ký được trên trang của buổi.
- Đến sân, nhân viên **điểm danh**; người chưa có điểm trình sẽ được nhân viên chấm nhanh khi điểm danh.
- Buổi giao lưu cũng có thể có lệ phí, cách giữ chỗ giống giải đấu.
- Xem các buổi mình đã đăng ký trong danh sách của trang Thi đấu khi đã đăng nhập.

## Điểm trình là gì
- Điểm trình trên thang **1 đến 7**, tách riêng cho **đơn** và **đôi**, kèm tên trình độ.
- Điểm thay đổi sau mỗi trận được tính điểm (giải đấu, buổi giao lưu có tính điểm).
- **Điểm tạm**: còn ít trận nên chưa chắc; đánh thêm thì điểm ổn định dần (độ tin cậy tăng).
- **Đã xác nhận**: nhân viên đã kiểm tại quầy.
- Xem điểm của mình ở **Điểm trình của tôi** (`/my-rating`).

## Bảng xếp hạng
- Trang **Bảng xếp hạng** (`/rankings`) có hai loại: xếp theo **điểm trình** và xếp theo **thành tích** (tổng 6 kết quả tốt nhất trong 52 tuần).
- Người xem chưa đăng nhập chỉ thấy tên rút gọn của những hồ sơ để chế độ công khai.

## Quyền riêng tư của hồ sơ thi đấu
- Hồ sơ có ba chế độ: **công khai**, **chỉ thành viên** (người đã đăng nhập mới thấy tên đầy đủ), **ẩn**. Người bị ẩn hiện dạng "Thành viên" kèm mã.
- Đổi chế độ, biệt danh, giới tính ở `/my-rating/profile`.

## Bấm điểm trận của mình
- Đang đánh một trận trong giải, người chơi có thể **bấm điểm** trận của chính mình từ **Giải của tôi**; nhân viên vẫn kiểm soát tỉ số ở quầy.

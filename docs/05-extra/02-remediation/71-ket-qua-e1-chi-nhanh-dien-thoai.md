# Kết quả 71 · E1: admin đổi được chi nhánh trên điện thoại

Nhánh: `fix/ke-hoach-71-e1-chi-nhanh-dien-thoai`, cắt từ backup @ `f2282a1`. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Vấn đề
Trên điện thoại (dưới 768 px), admin không có cách nào đổi chi nhánh đang xem, và cũng không biết mình đang xem chi nhánh nào:
- Ô chọn chi nhánh nằm trong khối `hidden md:flex` của `layouts/SidebarLayout.jsx`, nên chỉ hiện từ 768 px trở lên.
- Chú thích trong code ghi rằng ngăn "Thêm" có ô này, nhưng thực tế không có.

Ảnh trước khi sửa: `70-anh/p2-e1-menu-admin-dien-thoai.png` (ngăn "Thêm" chỉ có menu và tài khoản).

## 2. Đã sửa (theo câu trả lời Q1: thanh trên cùng luôn hiện)
| File | Thay đổi |
|---|---|
| `frontend/src/components/BranchSelect.jsx` (mới) | `BranchSelect` là ô chọn dùng chung, có `aria-label="Chi nhánh đang xem"`. `BranchSwitcherPill` là viên 🏬 trên desktop, giống hệt trước đây. `MobileBranchBar` là thanh mỏng `md:hidden` gồm 🏬 · CHI NHÁNH · ô chọn chiếm hết chiều ngang, có đủ lớp sáng/tối |
| `frontend/src/layouts/SidebarLayout.jsx` | Vùng nội dung thành một cột: **thanh chi nhánh** (không cuộn, chỉ khi `canSwitchBranch` = admin) rồi `<main>` tự cuộn bên dưới. Desktop dùng `BranchSwitcherPill` thay cho `<select>` viết tay. Sửa chú thích sai |
| `frontend/src/components/BranchSelect.test.jsx` (mới) | 7 test (xem §3) |
| `e2e/tests/04-bao-cao-doi-chi-nhanh.spec.js` | **Bỏ `test.fail`.** Tìm ô chọn theo tên "Chi nhánh đang xem" ở cả hai cỡ màn hình. Trên điện thoại cuộn trang xuống cuối rồi kiểm ô chọn vẫn nằm trong màn hình |
| `e2e/tests/05-quan-ly-chi-nhanh.spec.js` | Thêm bước kiểm: quản lý chi nhánh không có ô "Chi nhánh đang xem", ở cả laptop lẫn điện thoại |
| `71-anh/e1-sau-dien-thoai.png` | Ảnh sau khi sửa (390 px, trang Báo cáo) |

**Vì sao thanh nằm ngoài vùng cuộn, không dùng `sticky`:** trang quản trị tự cuộn bên trong `<main>`, và có trang có phần tử `sticky` riêng (ví dụ giỏ hàng ở `PosTab`, `sticky top-6`). Thanh đặt phía trên `<main>` nên luôn hiện mà không đè lên phần tử nào của trang, và không cần chỉnh offset ở trang nào.

Quản lý chi nhánh và nhân viên **không** thấy thanh: họ bị khoá vào chi nhánh của mình, nên màn hình không mất chỗ.

## 3. Kiểm
- **Vitest** `BranchSelect.test.jsx`, 7 test:
  - Ô chọn có tên truy cập, đủ chi nhánh, chọn đúng chi nhánh đang xem; đổi lựa chọn thì gọi `onSelect` với id dạng số.
  - Thanh điện thoại có `md:hidden`, đủ hai nửa sáng/tối; chưa có danh sách chi nhánh thì không vẽ gì.
  - Viên desktop có cùng tên truy cập.
  - Đọc mã nguồn layout: thanh đứng trước `<main>` và nằm trong điều kiện `canSwitchBranch`; layout không còn `<select>` viết tay.
- **Frontend:** `vitest run` 57 file, 719/719 đạt. ESLint 3 file sạch.
- **E2E**, chạy trong môi trường giống CI: worktree sạch `e71c-wt`, DB **mới** `bd_e2e71c_test`, build mới, server `NODE_ENV=production` ở :5183.
  | Lượt | Kết quả | Thời gian |
  |---|---|---|
  | 1 (DB mới) | **12/12 xanh thật**: luồng 4 trên điện thoại không còn "đỏ như dự kiến" | 1,0 phút |
  | 2 (cùng DB) | 12/12 xanh | 1,1 phút |
  | 3 (cùng DB) | 12/12 xanh | 1,2 phút |

  Log server cả 3 lượt: **0 dòng lỗi**.
- **Bấm tay** trong trình duyệt ở 375×812, đăng nhập admin:
  - `/reports`: thanh hiện "Chi nhánh chính".
  - Cuộn tới cuối trang: thanh vẫn ở trên cùng (top 8 px). Phần tử cuối của trang kết thúc ở 716 px, phía trên thanh tab dưới (736 px), nên không bị che.
  - Chọn "Chi nhánh Quận 3": trang tải lại, "0/3 sân đang khai thác", `admin_selected_branch_id = 2`.
  - Giao diện sáng: thanh nền xanh nhạt, chữ đọc rõ.
  - Mở ngăn "Thêm": ngăn phủ lên trên thanh như bình thường.
  - Đổi lại chi nhánh chính.
  - Về cỡ desktop: viên chọn chi nhánh ở góc trên phải y như trước, không có thanh điện thoại.

## 4. Ảnh hưởng
- Chỉ đụng frontend khung quản trị. Không đụng backend, không có migration.
- Trên điện thoại, admin mất khoảng 45 px chiều cao cho thanh. Các vai trò khác không đổi gì.

## 5. Còn chờ bạn
- Duyệt rồi merge vào backup. Sau đó tôi cắt nhánh E3 (tab "Đơn online", chốt và huỷ đơn). Đây là phần lớn nhất, có cả backend.
- Môi trường kiểm còn để nguyên: :5183 (DB `bd_e2e71c_test`, worktree `e71c-wt`), cùng :5181 và :5182 của E4/E2.

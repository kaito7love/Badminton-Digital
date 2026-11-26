# Kết quả 71 · E4: gắn nhãn với ô nhập ở trang đăng nhập

Nhánh: `fix/ke-hoach-71-e4-nhan-dang-nhap`, cắt từ backup @ `07401ac`, kèm 2 commit kế hoạch 71. Chưa merge, chưa push.
Trạng thái: **chờ bạn duyệt kết quả.**

## 1. Vấn đề
Ở `/login`, hai nhãn "Số điện thoại hoặc Email" và "Mật khẩu" không gắn với ô nhập: thiếu `htmlFor` ở nhãn và `id` ở ô. Hậu quả:
- Trình đọc màn hình không đọc được tên ô.
- Bấm vào nhãn không đưa con trỏ vào ô.
- Trong cây truy cập, ô mật khẩu không có tên.

Khi đọc code tôi thấy thêm hai trang bị y như vậy: **Quên mật khẩu** (1 nhãn) và **Đặt lại mật khẩu** (2 nhãn). Trang Đăng ký đã gắn đủ.

## 2. Đã sửa
| File | Thay đổi |
|---|---|
| `frontend/src/pages/Login/LoginPage.jsx` | `login-identifier`, `login-password` |
| `frontend/src/pages/Login/ForgotPasswordPage.jsx` | `forgot-email` |
| `frontend/src/pages/Login/ResetPasswordPage.jsx` | `reset-new-password`, `reset-confirm-password` |
| `frontend/src/pages/Login/loginLabels.test.jsx` (mới) | 16 test, render 4 trang đăng nhập/đăng ký/quên/đặt lại bằng `react-dom/server`. Kiểm: mỗi `<label>` có `for` trỏ tới **đúng một** ô; mỗi ô (trừ hidden/submit) có `id` và có nhãn trỏ tới; không có `id` trùng; tên các nhãn đúng như đang hiện |
| `e2e/tests/fixtures.js` | Thêm helper `submitLoginForm(page, id, pw)`, điền form theo nhãn (`getByLabel`) thay cho chọn theo thuộc tính `autocomplete` / `type` |
| `e2e/tests/01-dat-san.spec.js` | Sau khi bị chuyển sang `/login`, test điền form **ngay trên trang đó**. Trước đây test mở lại `/login` bằng `goto`, khác với người dùng thật và làm mất `from` mà trang đặt sân truyền theo |
| `e2e/tests/06-doi-mat-khau.spec.js` | Thiết bị C đăng nhập qua `submitLoginForm` |

Giao diện giữ nguyên: chỉ thêm thuộc tính, không đổi class.

## 3. Kiểm
- **Test mới đỏ khi chưa sửa:** tạm bỏ bản sửa của 3 trang thì 3 test "mỗi nhãn trỏ tới đúng một ô" đỏ đúng ở LoginPage, ForgotPasswordPage, ResetPasswordPage. Có bản sửa thì 16/16 xanh.
- **Frontend:** `vitest run` 56 file, 712/712 đạt. ESLint `src/pages/Login` sạch.
- **E2E**, chạy trong môi trường giống CI: worktree sạch `e71-wt`, DB **mới** `bd_e2e71_test` (migrate + seed), build frontend mới, server `NODE_ENV=production` ở :5181.
  | Lượt | Kết quả | Thời gian |
  |---|---|---|
  | 1 (DB mới) | 12/12 đạt: 11 xanh + luồng 4 trên điện thoại "đỏ như dự kiến" (E1, chưa sửa) | 1,6 phút |
  | 2 (cùng DB) | 12/12 đạt | 1,7 phút |
  | 3 (cùng DB) | 12/12 đạt | 1,5 phút |

  Log server cả 3 lượt: **0 dòng lỗi**. Luồng 1 nay điền form ngay trên trang được chuyển tới và vẫn quay về đúng lựa chọn ở `/dat-san`.
- **Trình duyệt thật** (bản build ở :5181):
  - `input.labels` của `/login`, `/forgot-password` và `/reset-password?token=…` đều trả đúng nhãn của ô.
  - Bấm nhãn "Mật khẩu" thì con trỏ vào ô `login-password`.
  - Chụp màn hình `/login`: giao diện y như trước.

## 4. Ảnh hưởng
- Không đụng backend, không có migration, không đổi giao diện.
- E2E bớt một chỗ phụ thuộc vào chi tiết HTML (`autocomplete`, `type`).

## 5. Còn chờ bạn
- Duyệt rồi merge vào backup. Sau đó tôi cắt nhánh E2 (thẻ thiết bị) từ backup.
- Còn để nguyên: worktree `scratchpad/e71-wt` (node_modules dùng chung với `p3-wt` qua junction), DB `bd_e2e71_test`, server :5181.

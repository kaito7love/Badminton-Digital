# 52 — Kết quả B2: mỗi thiết bị một phiên đăng nhập (R3)

> Ngày: 18/11/2026 · Nhánh `feat/phien-da-thiet-bi` (tách từ `backup/main-truoc-giai-doan-a`) · Thuộc [kế hoạch 50](50-ke-hoach-giai-doan-b.md); bằng chứng "trước": [49](49-bang-chung-loi-truoc-giai-doan-b.md) §1. **Chưa merge, chưa push.**

## Đã làm
- Bảng `user_sessions` (migration `20261118100002`, có `down`): mỗi dòng một thiết bị — `sid`, hash sha256 refresh token hiện tại + trước đó (ân hạn 30 s), user-agent, IP, `last_used_at`. Model `UserSession`, quan hệ khai trong `models/index.js`.
- Refresh token và access token mang `sid`. `login`/`register`/`changePassword` mở **phiên mới**, không đụng phiên khác. Xoay vòng + so-và-đổi + ân hạn giữ nguyên logic cũ nhưng chạy **trên dòng phiên**.
- `authMiddleware` và `sseAuthMiddleware` từ chối access token có `sid` mà phiên đã bị xoá → **đăng xuất một thiết bị chỉ cắt thiết bị đó, tức thì**. Đổi/đặt lại mật khẩu: tăng `token_version` + xoá mọi phiên (thiết bị đang đổi nhận phiên mới).
- Trần 10 phiên mỗi tài khoản (bỏ phiên dùng lâu nhất); vòng quét 5 phút dọn phiên không dùng > 8 ngày.
- Cập nhật mô tả auth trong `CLAUDE.md`.

## Bằng chứng (so với [49](49-bang-chung-loi-truoc-giai-doan-b.md))
Cùng 4 bước, chạy lại bằng [52-anh/r3-kiem-chung.sh](52-anh/r3-kiem-chung.sh) → [52-anh/r3-sau-khi-sua.txt](52-anh/r3-sau-khi-sua.txt):

| Bước | Trước khi sửa | Sau khi sửa |
|---|---|---|
| A làm mới phiên sau khi B đăng nhập | **401** | **200**, nhận refresh token mới |
| B làm mới phiên | — | 200 |
| A đăng xuất → access token của A | — | 401 ngay |
| A đăng xuất → B `/auth/me` và refresh | — | 200 và 200 |

Test: `npm test` backend, `npm run lint` 0 lỗi; **`npm run test:security` 150/150 trên DB thử `bd_b2_test`** (có 7 test mới: hai thiết bị độc lập, xoay độc lập, đăng xuất một thiết bị, đổi mật khẩu cắt thiết bị khác, trần 10 phiên, token bản cũ bị từ chối, lưu user-agent). Test đơn vị `sessionRotation` (25) và `changePassword` được viết lại cho khung phiên.

## Hạn chế / cần biết
- **Nâng cấp cần đăng nhập lại một lần**: refresh token không có `sid` (của bản cũ) bị từ chối. Bản demo reset mỗi đêm nên không ảnh hưởng; một bản cài thật sẽ đá mọi người ra một lần.
- Cột `users.refresh_token`/`previous_refresh_*` không còn được ghi nhưng **còn trong DB** — gỡ ở migration sau.
- Mỗi request có `sid` tốn thêm một truy vấn `COUNT` trên `user_sessions` (có chỉ mục `sid` unique). Chưa chạy lại k6 để đo ảnh hưởng.
- Bước 6 của script dùng lại refresh token của B vừa xoay ở bước 5 nên là kết quả **ân hạn 30 s** (chỉ cấp access token) — vẫn 200 nhưng không phải xoay mới.
- **Chưa có giao diện** "thiết bị đang đăng nhập" / đăng xuất từ xa; user-agent/IP đã lưu sẵn cho việc đó. Chưa chụp cảnh hai trình duyệt thật.
- Hạn chế R3 gốc chưa đụng: login vẫn giới hạn 10 lần/15 phút/IP.

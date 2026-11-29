# 50 — Kết quả B1: bỏ `alert()` (N1)

> Ngày: 18/11/2026 · Nhánh `feat/bo-alert-giao-dien` (tách từ `backup/main-truoc-giai-doan-a`) · Thuộc [kế hoạch 50](50-ke-hoach-giai-doan-b.md), bằng chứng "trước" ở [49](49-bang-chung-loi-truoc-giai-doan-b.md). **Chưa merge, chưa push.**

## Đã làm
- Thêm **toast** thay vì `InlineNotice` như kế hoạch ghi: 40 lời gọi nằm cả trong modal và nút bấm ở 14 trang; một thông báo gắn đầu trang sẽ bị modal che. `utils/toast.js` (kho thuần, tối đa 4 cái, gộp trùng) + `components/ToastHost.jsx` (portal `z-[1000]`, tự tắt 4–8 s, nút ✕, `role=alert` cho lỗi) gắn một lần ở `App.jsx`. `InlineNotice` vẫn dùng ở các trang đã có.
- Thay 40 lời gọi ở 14 tệp: có `err` → `toast.error`, thông báo thành công (gộp hồ sơ) → `toast.success`, kiểm tra phía client → `toast.warning`.
- ESLint: luật `no-restricted-syntax` cấm `alert()`/`window.alert()` trong `src/` (CI đã chạy lint). `SettingsPage.jsx` được miễn theo yêu cầu chủ dự án (chưa làm trang đó) — còn 3 `alert()` ở đó.

## Bằng chứng (so với [49](49-bang-chung-loi-truoc-giai-doan-b.md))
- `grep` sau B1: [50-anh/grep-alert-sau-b1.txt](50-anh/grep-alert-sau-b1.txt) — chỉ còn 3 dòng của `SettingsPage`.
- Chrome thật, admin, `/retail` → tab Mã giảm giá → "Thêm mã" → gửi form trống từ trong modal: log [50-anh/toast-voucher-log.json](50-anh/toast-voucher-log.json) có `dialog: null` (không còn hộp thoại) và toast "Cần mã và giá trị giảm hợp lệ"; ảnh [50-anh/toast-voucher-2-sau-khi-gui-form-trong.png](50-anh/toast-voucher-2-sau-khi-gui-form-trong.png) thấy toast nằm **trên** modal. Ảnh trước đó: `toast-voucher-1-modal-mo.png`. Kịch bản: `50-anh/chup-toast.js`.
- Vitest 552/552 (thêm `utils/toast.test.js` 5 case), `npm run lint` 0 lỗi (21 cảnh báo cũ), `npm run build` OK.

## Chưa làm / hạn chế
- Mới chụp **một** trang (Mã giảm giá) trên Chrome thật; 13 trang còn lại chỉ được xác nhận bằng grep, lint và build, không phải bằng cách bấm từng nút lỗi.
- Chưa kiểm tra màn hình điện thoại và giao diện sáng.
- `confirm()`/`prompt()` còn **15 lời gọi** (xác nhận xoá…) — ngoài phạm vi B1; thay chúng cần một hộp xác nhận riêng.
- Toast chưa có test render (chỉ test kho).

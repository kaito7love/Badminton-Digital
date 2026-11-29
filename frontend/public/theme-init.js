/*
 * Gắn lớp `dark` lên <html> TRƯỚC lần vẽ đầu tiên (kế hoạch 66, lớp B).
 * ThemeContext chỉ chạy sau khi React khởi động; trước đó body không có lớp `dark`
 * nên trang chớp nền sáng lúc F5 / mở thẳng đường dẫn. File riêng (không viết nội
 * tuyến trong index.html) vì CSP chỉ cho `script-src 'self'`.
 * Cùng khoá và cùng mặc định với `src/contexts/ThemeContext.jsx`: localStorage `theme`, mặc định 'dark'.
 */
(function () {
  var theme = 'dark';
  try {
    theme = window.localStorage.getItem('theme') || 'dark';
  } catch (e) {
    /* localStorage bị chặn (chế độ riêng tư…) — giữ mặc định tối */
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
})();

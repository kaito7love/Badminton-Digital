// Kế hoạch 70 (P2): E2E cho 6 luồng chính, chạy với app giống bản Render (backend phục vụ luôn bản build frontend,
// một origin). Server phải chạy sẵn ở E2E_BASE_URL trên một DB vừa migrate + seed (xem e2e/README.md). Mỗi luồng
// chạy ở hai cỡ màn hình: laptop 1440×900 và điện thoại 390×844.
const { defineConfig } = require('@playwright/test');

const isCI = Boolean(process.env.CI);

module.exports = defineConfig({
  testDir: './tests',
  // Một worker: các luồng dùng chung một DB và giới hạn của server (đặt sân, mở sân…), chạy tuần tự cho dễ đọc lỗi.
  workers: 1,
  fullyParallel: false,
  // Không tự thử lại: E2E đang ở giai đoạn "chỉ cảnh báo" để xem có chập chờn không, thử lại sẽ che mất điều đó.
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5180',
    // Trên máy dùng Chrome đã cài; trên CI runner tải Chromium của Playwright (`npx playwright install chromium`).
    channel: isCI ? undefined : 'chrome',
    headless: true,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    colorScheme: 'dark',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off'
  },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'dien-thoai',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    }
  ]
});

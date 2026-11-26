import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      },
      '/static': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      }
    }
  },
  // Kế hoạch 70 (P3): chỉ dùng khi chạy `vitest run --coverage` (CI). Tính trên mọi file trong src/, kể cả file
  // chưa có test, để con số không đẹp giả. Không đặt ngưỡng chặn.
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/**/*.fixture.*'],
      reporter: ['text-summary', 'json-summary']
    }
  }
});

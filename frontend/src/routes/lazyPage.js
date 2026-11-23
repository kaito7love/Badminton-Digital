import { lazy } from 'react';
import { pageLoadStore } from './pageLoadStore';

/**
 * `React.lazy` cho một TRANG (route) — mọi trang tải lười phải dùng hàm này thay cho `lazy()` trực tiếp, để thanh
 * tiến trình (`RouteProgressBar`) biết đang chờ tải mã trang (kế hoạch 66). Trang đã được tải trước (prefetch) thì
 * promise xong ngay, thanh tiến trình không kịp hiện.
 */
export function lazyPage(factory, store = pageLoadStore) {
  return lazy(() => store.track(factory()));
}

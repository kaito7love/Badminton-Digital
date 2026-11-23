// Tải trước mã các trang chính phía khách khi trình duyệt rảnh (kế hoạch 66, lớp D) — cùng kiểu adminPrefetch.js.
// Lần đầu bấm sang Đặt sân / Cửa hàng / Thi đấu / Giỏ hàng khi đó không còn phải chờ tải (~18 KB gzip cả bốn, đo từ
// bản build). Gọi lại đúng các factory import() mà AppRoutes / competition/routes dùng, nên trình duyệt chỉ tải một lần.
import { cancelIdle, requestIdle, shouldSkipPrefetch } from './adminPrefetch';

const LOADERS = {
  booking: () => import('../pages/Booking/BookingPage'),
  shop: () => import('../pages/Shop/ShopPage'),
  hub: () => import('../features/competition/pages/hub/HubPage'),
  cart: () => import('../pages/Cart/CartPage'),
  myBookings: () => import('../pages/MyBookings/MyBookingsPage'),
  account: () => import('../pages/Account/AccountPage'),
};

/**
 * Trang nào nên tải trước. Ai cũng có 4 trang công khai; khách đã đăng nhập thêm Lịch của tôi + Tài khoản.
 * Không tải trang thi đấu khi tính năng đang tắt. Thuần — test bằng Vitest.
 */
export function customerPrefetchKeys({ role, competitionOn = true } = {}) {
  const keys = ['booking', 'shop', ...(competitionOn ? ['hub'] : []), 'cart'];
  if (role === 'customer') keys.push('myBookings', 'account');
  return keys;
}

const done = new Set();

/** Lên lịch tải trước khi rảnh; gọi nhiều lần (mỗi trang khách dựng lại header) cũng chỉ tải mỗi trang một lần. */
export function scheduleCustomerPrefetch(opts) {
  if (shouldSkipPrefetch()) return () => {};
  const keys = customerPrefetchKeys(opts).filter((k) => !done.has(k));
  if (keys.length === 0) return () => {};
  const id = requestIdle(() => {
    keys.forEach((k) => {
      done.add(k);
      LOADERS[k]().catch(() => done.delete(k)); // lỗi mạng: để lần sau thử lại, không làm hỏng trang đang xem
    });
  });
  return () => cancelIdle(id);
}

// Tiêu đề tab trình duyệt theo trang (kế hoạch 80 đợt 2). Trước đây mọi trang cùng một tiêu đề, mở 5 tab không phân biệt được.
// Bảng thuần, có test: mỗi `path` khai báo trong AppRoutes.jsx và features/competition/routes.jsx phải có một dòng ở đây.
// Trang có tên riêng (sản phẩm, giải đấu…) đặt tiêu đề cụ thể hơn sau khi tải xong bằng `usePageTitle`.

export const SITE_NAME = 'Badminton Digital';

export const PAGE_TITLES = {
  '/': 'Đặt sân cầu lông',
  '/dat-san': 'Đặt sân',
  '/shop': 'Cửa hàng',
  '/shop/:id': 'Sản phẩm',
  '/cart': 'Giỏ hàng',
  '/checkout': 'Thanh toán',
  '/orders': 'Đơn hàng của tôi',
  '/orders/:id': 'Chi tiết đơn hàng',
  '/thanh-toan/vnpay': 'Kết quả thanh toán',
  '/login': 'Đăng nhập',
  '/register': 'Đăng ký',
  '/forgot-password': 'Quên mật khẩu',
  '/reset-password': 'Đặt lại mật khẩu',
  '/my-bookings': 'Lịch đặt sân của tôi',
  '/notifications': 'Thông báo',
  '/account': 'Tài khoản',

  '/dashboard': 'Tổng quan',
  '/inbox': 'Thông báo nội bộ',
  '/courts': 'Quản lý sân',
  '/courts/layout': 'Sơ đồ mặt bằng',
  '/bookings': 'Đặt sân (quầy)',
  '/accessories': 'Dịch vụ & kho',
  '/retail': 'Bán lẻ',
  '/customers': 'Khách hàng',
  '/employees': 'Nhân viên',
  '/reports': 'Báo cáo',
  '/history': 'Lịch sử',
  '/activity-log': 'Nhật ký hoạt động',
  '/audit': 'Nhật ký hệ thống',
  '/settings': 'Cài đặt',

  '/competition': 'Thi đấu',
  '/competition/tournaments': 'Giải đấu',
  '/competition/tournaments/new': 'Tạo giải đấu',
  '/competition/tournaments/:id': 'Giải đấu',
  '/competition/tournaments/:id/board': 'Bảng điểm giải',
  '/competition/sessions': 'Giao lưu',
  '/competition/sessions/:id': 'Buổi giao lưu',
  '/competition/sessions/:id/board': 'Bảng điểm giao lưu',
  '/competition/players': 'Người chơi',
  '/competition/players/:id': 'Hồ sơ người chơi',
  '/competition/players/:id/assess': 'Đánh giá trình độ',
  '/competition/fees': 'Lệ phí online',
  '/competition/reviews': 'Chờ duyệt',
  '/competition/live/:matchId': 'Chấm điểm trực tiếp',
  '/competition/score/:matchId': 'Nhập tỉ số',

  '/my-rating': 'Trình độ của tôi',
  '/my-rating/assess': 'Tự đánh giá trình độ',
  '/my-rating/profile': 'Hồ sơ thi đấu',
  '/my-tournaments': 'Giải của tôi',
  '/my-matches/:matchId/score': 'Chấm điểm trận',

  '/thi-dau': 'Thi đấu',
  '/thi-dau/giai/:id': 'Giải đấu',
  '/thi-dau/giao-luu/:id': 'Buổi giao lưu',
  '/rankings': 'Bảng xếp hạng',
  '/players/:id': 'Hồ sơ người chơi',
};

export const NOT_FOUND_TITLE = 'Không tìm thấy trang';

const matches = (pattern, pathname) => {
  const a = pattern.split('/').filter(Boolean);
  const b = pathname.split('/').filter(Boolean);
  if (a.length !== b.length) return false;
  return a.every((seg, i) => seg.startsWith(':') ? b[i] !== '' : seg === b[i]);
};

// Đường dẫn cụ thể thắng đường dẫn có tham số (`/courts/layout` trước `/courts/:x`, `/competition/tournaments/new` trước `:id`).
const ORDERED = Object.keys(PAGE_TITLES).sort((x, y) => (x.match(/:/g) || []).length - (y.match(/:/g) || []).length);

export function pageTitleFor(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  const hit = ORDERED.find((pattern) => matches(pattern, clean));
  return hit ? PAGE_TITLES[hit] : NOT_FOUND_TITLE;
}

export function documentTitle(title) {
  return title ? `${title} · ${SITE_NAME}` : SITE_NAME;
}

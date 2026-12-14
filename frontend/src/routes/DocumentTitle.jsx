import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { documentTitle, pageTitleFor } from './pageTitles';

// Đặt tiêu đề tab mỗi lần đổi trang (kế hoạch 80 đợt 2). Đặt trước <Routes> nên chạy trước hiệu ứng của trang:
// trang nào gọi `usePageTitle` sau khi tải xong sẽ ghi đè bằng tiêu đề cụ thể hơn.
export default function DocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = documentTitle(pageTitleFor(pathname));
  }, [pathname]);
  return null;
}

// Tiêu đề riêng của một trang khi đã biết tên (vd tên sản phẩm, tên giải). `title` rỗng → giữ tiêu đề chung theo đường dẫn.
export function usePageTitle(title) {
  useEffect(() => {
    if (title) document.title = documentTitle(title);
  }, [title]);
}

import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import SiteHeader from '../components/site/SiteHeader';
import SiteFooter from '../components/site/SiteFooter';

/**
 * Vỏ chung cho mặt tiền dành cho khách: cửa hàng, lịch đặt, tài khoản.
 *
 * Cố tình KHÔNG dùng SidebarLayout — khách không có việc gì với "Quản Lý Sân"
 * hay "Nhân Viên", bày ra chỉ tổ dẫn họ bấm vào rồi lãnh 403. Ngược lại nhân
 * viên lỡ ghé qua đây vẫn có một đường về bàn làm việc của mình (menu tên ở header).
 *
 * Header và thanh tab dưới trên điện thoại là SiteHeader dùng chung với Trang chủ và khu Thi đấu (kế hoạch 28); mọi mục
 * menu nằm trong components/site/siteNav.js, không khai báo ở đây.
 *
 * Giao diện sáng / tối: theo ThemeContext như bàn làm việc. Chế độ sáng gắn lớp `.kinetic-light` lên gốc để
 * styles/kinetic.css đổi bảng màu của skin chỉ trong khung này (trang chủ cũng dùng kinetic.css nhưng không
 * gắn lớp đó nên giữ nguyên bản tối). Mọi trang trong khung phải có cặp màu sáng/tối (`text-slate-900 dark:text-white`...).
 */

// `clearBottomBar`: trang có thanh `fixed` riêng ngay trên thanh tab dưới (thanh tóm tắt của /dat-san) — chân trang chừa chỗ cho nó.
export default function CustomerLayout({ eyebrow, title, subtitle, action, clearBottomBar = false, children }) {
  const themeCtx = useTheme();
  // Không có ThemeProvider (test, nhúng riêng) → như mặc định của app là tối.
  const light = Boolean(themeCtx) && themeCtx.theme === 'light';

  return (
    <div className={`kinetic-surface nike-grid-bg flex flex-col${light ? ' kinetic-light' : ''}`}>
      <SiteHeader />

      <main id="noi-dung" tabIndex={-1} className="outline-none relative z-10 mx-auto w-full max-w-7xl flex-1 px-5 pb-28 pt-10 sm:px-6 lg:pb-20">
        {(title || eyebrow) && (
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div>
              {eyebrow && <div className="live-ticker mb-4">{eyebrow}</div>}
              {title && (
                <h1 className="font-kinetic text-4xl font-black uppercase tracking-tighter text-slate-900 dark:text-white sm:text-5xl">
                  {title}
                </h1>
              )}
              {subtitle && <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-400">{subtitle}</p>}
            </div>
            {action}
          </div>
        )}

        {children}
      </main>

      <SiteFooter clearBottomBar={clearBottomBar} />
    </div>
  );
}

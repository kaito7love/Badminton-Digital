import React from 'react';
import FeatureStatusGate from './FeatureStatusGate';
import SiteHeader from '../../../components/site/SiteHeader';
import SiteFooter from '../../../components/site/SiteFooter';

// Khung riêng của khu công khai "Thi đấu" (/thi-dau — plan 27): xem giải / buổi giao lưu của sân, đăng ký online. Cố tình KHÔNG dùng
// CustomerLayout hay SidebarLayout — không có menu bán hàng hay nhân viên. Theo giao diện sáng / tối của app.
//
// Header và thanh tab dưới trên điện thoại là SiteHeader dùng chung với Trang chủ và khung khách (kế hoạch 28): khu này không còn
// header riêng, tên thương hiệu không bị chữ "Thi đấu" thay chỗ, và "Trang chủ" luôn dẫn về trang chủ của cả site ("/") và không
// bao giờ sáng ở đây — các quy tắc đó nay nằm trong components/site/siteNav.js và có test ở đó.
export default function PublicShell({ children, title, subtitle }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SiteHeader />

      <main id="noi-dung" tabIndex={-1} className="outline-none mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 lg:pb-16">
        {(title || subtitle) && (
          <div className="mb-5">
            {title && <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">{title}</h1>}
            {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
        )}
        <FeatureStatusGate>{children}</FeatureStatusGate>
      </main>

      <SiteFooter />
    </div>
  );
}

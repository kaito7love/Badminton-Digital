import React from 'react';
import FeatureStatusGate from './FeatureStatusGate';
import { useTheme } from '../../../contexts/ThemeContext';
import SiteHeader from '../../../components/site/SiteHeader';
import SiteFooter from '../../../components/site/SiteFooter';

// Khung riêng của khu công khai "Thi đấu" (/thi-dau — plan 27): xem giải / buổi giao lưu của sân, đăng ký online. Cố tình KHÔNG dùng
// CustomerLayout hay SidebarLayout — không có menu bán hàng hay nhân viên. Theo giao diện sáng / tối của app.
//
// Header và thanh tab dưới trên điện thoại là SiteHeader dùng chung với Trang chủ và khung khách (kế hoạch 28): khu này không còn
// header riêng, tên thương hiệu không bị chữ "Thi đấu" thay chỗ, và "Trang chủ" luôn dẫn về trang chủ của cả site ("/") và không
// bao giờ sáng ở đây — các quy tắc đó nay nằm trong components/site/siteNav.js và có test ở đó.
//
// Kế hoạch 80 đợt 5 (hướng a): cùng nền Kinetic, cùng lề và cùng kiểu tiêu đề với CustomerLayout — trước đây khu này lề trái
// 123 px trong khi logo header ở 67 px, nền và chữ khác hẳn phần còn lại của trang khách.
export default function PublicShell({ children, title, subtitle }) {
  const themeCtx = useTheme();
  const light = Boolean(themeCtx) && themeCtx.theme === 'light';
  return (
    <div className={`kinetic-surface nike-grid-bg flex min-h-screen flex-col text-slate-900 dark:text-slate-100${light ? ' kinetic-light' : ''}`}>
      <SiteHeader />

      <main id="noi-dung" tabIndex={-1} className="outline-none relative z-10 mx-auto w-full max-w-7xl flex-1 px-5 pb-28 pt-8 sm:px-6 lg:pb-16">
        {(title || subtitle) && (
          <div className="mb-5">
            {title && <h1 className="font-kinetic text-3xl font-black uppercase tracking-tight text-slate-900 dark:text-white sm:text-4xl">{title}</h1>}
            {subtitle && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
          </div>
        )}
        <FeatureStatusGate>{children}</FeatureStatusGate>
      </main>

      <SiteFooter />
    </div>
  );
}

import React from 'react';
import CustomerLayout from '../../layouts/CustomerLayout';

/**
 * Khung chung của đăng nhập / đăng ký / quên & đặt lại mật khẩu (kế hoạch 80 đợt 5, hướng (a)).
 * Trước đây bốn trang là "hệ thứ tư": không header, nền riêng, chữ riêng, nút gradient riêng, chỉ có bản tối.
 * Giờ nằm trong CustomerLayout (header + chân trang chung, giao diện sáng/tối theo app) và dùng đúng vật liệu Kinetic của
 * trang khách: thẻ `nike-card-static`, ô `booking-input`, nút chính `btn-nike-bolt`.
 */
export const AUTH_LABEL = 'block text-sm font-semibold text-slate-700 dark:text-slate-300';
export const AUTH_INPUT = 'booking-input';
export const AUTH_BUTTON = 'btn-nike-bolt w-full justify-center !px-6 !py-4 disabled:cursor-wait disabled:opacity-70';

export default function AuthShell({ title, subtitle, children }) {
  return (
    <CustomerLayout>
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <h1 className="font-kinetic text-3xl font-black uppercase tracking-tight text-slate-900 dark:text-white sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
        </div>
        <div className="nike-card-static space-y-6 p-6 sm:p-8">{children}</div>
      </div>
    </CustomerLayout>
  );
}

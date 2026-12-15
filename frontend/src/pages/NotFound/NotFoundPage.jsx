import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Trang 404 (kế hoạch 80 đợt 2). Trước đây đường dẫn lạ lặng lẽ quay về trang chủ — người dùng gõ sai không biết vì sao.
 * `staff`: vẽ trong khung quản trị (giữ menu), nút về bàn làm việc; ngược lại vẽ trong khung khách, nút về trang chủ / đặt sân.
 */
export function NotFoundView({ pathname = '', staff = false, homePath = '/' }) {
  const primary =
    'inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400';
  const secondary =
    'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800';
  return (
    <section className="mx-auto max-w-xl py-16 text-center" aria-labelledby="not-found-title">
      <p className="text-6xl font-black text-emerald-600 dark:text-emerald-400">404</p>
      <h1 id="not-found-title" className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">Không tìm thấy trang</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-400">
        Đường dẫn{' '}
        <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-200">{pathname}</code>{' '}
        không tồn tại hoặc đã được đổi.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {staff ? (
          <Link to={homePath} className={primary}>Về bàn làm việc</Link>
        ) : (
          <>
            <Link to="/" className={primary}>Về trang chủ</Link>
            <Link to="/dat-san" className={secondary}>Đặt sân</Link>
          </>
        )}
      </div>
    </section>
  );
}

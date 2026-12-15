import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { redirectAfterLogin } from '../../utils/roles';

import AuthShell, { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from './AuthShell';
// Tài khoản mẫu chỉ hiện trên máy dev, hoặc ở bản demo công khai build với
// VITE_SHOW_DEMO_ACCOUNTS=true. Build production mặc định không có khối này:
// điều kiện là hằng số lúc build nên Vite bỏ luôn cả chuỗi mật khẩu khỏi bundle.
const SHOW_DEMO_ACCOUNTS = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true';

// Admin: bản demo công khai chỉ hiện email để người xem biết có vai trò này —
// mật khẩu là DEMO_ADMIN_PASSWORD bí mật của chủ dự án (demoSeedGuard.js), không
// in ra: ai cũng vào admin thì người xem trước xoá nhân viên, đổi giá, huỷ hoá đơn
// — hỏng demo của người xem sau. `password: null` → hiện "không công khai".
const DEMO_ACCOUNTS = [
  { label: 'Admin (toàn chuỗi)', identifier: 'admin@badminton.com', password: import.meta.env.DEV ? 'Admin@123' : null },
  { label: 'Quản lý Chi nhánh Quận 3', identifier: 'manager.q3@badminton.com', password: 'Manager@123' },
  { label: 'Quản lý Chi nhánh Quận 7', identifier: 'manager.q7@badminton.com', password: 'Manager@123' },
  { label: 'NV Chi nhánh chính', identifier: 'employee@badminton.com', password: 'Employee@123' },
  { label: 'NV Chi nhánh Quận 3', identifier: 'employee.q3@badminton.com', password: 'Employee@123' },
  { label: 'NV Chi nhánh Quận 7', identifier: 'employee.q7@badminton.com', password: 'Employee@123' },
  { label: 'Khách hàng', identifier: '0903333333', password: 'Customer@123' },
];

function DemoAccounts() {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-100 dark:bg-slate-950/80 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
      <p className="mb-1 font-bold text-slate-800 dark:text-slate-200">Tài khoản dùng thử</p>
      {DEMO_ACCOUNTS.map((account) => (
        <p key={account.identifier}>
          {account.label}: <span className="text-emerald-700 dark:text-emerald-400 font-mono">{account.identifier}</span> /{' '}
          {account.password
            ? <span className="text-emerald-700 dark:text-emerald-400 font-mono">{account.password}</span>
            : <span className="italic text-slate-600 dark:text-slate-500">mật khẩu không công khai</span>}
        </p>
      ))}
      {/* Chỉ bản demo công khai có reset hằng đêm và khoá tài khoản (DEMO_MODE) — máy dev thì không. */}
      {!import.meta.env.DEV && (
        <p className="pt-1 text-slate-600 dark:text-slate-500">
          Dữ liệu demo tự khôi phục mỗi đêm; tài khoản demo không đổi được mật khẩu.
        </p>
      )}
    </div>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from?.pathname || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const user = await login(identifier, password);

      // Đích đến phải hợp với vai trò. Trước đây mọi người đều bị đẩy về
      // /dashboard, kể cả khách hàng — mà /reports/dashboard chặn 'customer',
      // nên khách đăng nhập xong chỉ thấy một màn hình lỗi 403.
      navigate(redirectAfterLogin(user, from), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Đăng nhập không thành công');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Đăng nhập" subtitle="Đặt sân, theo dõi lịch và đơn hàng của bạn.">

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="login-identifier" className={AUTH_LABEL}>Số điện thoại hoặc email</label>
            <input
              id="login-identifier"
              type="text"
              inputMode="text"
              autoComplete="username"
              placeholder="0903 333 333 hoặc ban@email.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className={AUTH_INPUT}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className={AUTH_LABEL}>Mật khẩu</label>
              <Link to="/forgot-password" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-emerald-400 transition-colors">
                Quên mật khẩu?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={AUTH_INPUT}
              required
            />
          </div>

          {error && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className={AUTH_BUTTON}
          >
            {loading ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Chưa có tài khoản?{' '}
          <Link to="/register" state={location.state} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
            Đăng ký bằng số điện thoại
          </Link>
        </p>

        {SHOW_DEMO_ACCOUNTS && <DemoAccounts />}

        <div className="text-center pt-2">
          <Link to="/" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-emerald-400 transition-colors">
            ← Về trang chủ
          </Link>
        </div>

    </AuthShell>
  );
}

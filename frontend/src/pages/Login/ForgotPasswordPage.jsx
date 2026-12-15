import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../../services/apiServices';

import AuthShell, { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from './AuthShell';
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sentMessage, setSentMessage] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await authService.forgotPassword({ email });
      setSentMessage(res.data?.message || 'Nếu email tồn tại, link đặt lại mật khẩu đã được gửi.');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Không gửi được email đặt lại mật khẩu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Quên mật khẩu" subtitle="Nhận link đặt lại mật khẩu qua email.">

        {sentMessage ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-2">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{sentMessage}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Link có hiệu lực trong 15 phút. Nhớ kiểm tra cả hộp thư rác.</p>
            </div>
            <Link
              to="/login"
              className={`${AUTH_BUTTON} flex`}
            >
              Quay lại đăng nhập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Nhập email tài khoản của bạn. Hệ thống sẽ gửi link đặt lại mật khẩu tới hộp thư đó.
            </p>

            <div className="space-y-2">
              <label htmlFor="forgot-email" className={AUTH_LABEL}>Email tài khoản</label>
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@badminton.com"
                className={AUTH_INPUT}
                required
                autoFocus
              />
            </div>

            {error && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className={AUTH_BUTTON}
            >
              {loading ? 'Đang gửi...' : 'Gửi link đặt lại'}
            </button>
          </form>
        )}

        <div className="text-center pt-2">
          <Link to="/login" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-emerald-400 transition-colors">
            ← Quay lại trang đăng nhập
          </Link>
        </div>
    </AuthShell>
  );
}

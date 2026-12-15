import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../../services/apiServices';
import { PASSWORD_MIN_LENGTH, PASSWORD_HINT } from '../../utils/passwordRules';
import { serverMessage } from '../../utils/serverMessage';

import AuthShell, { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from './AuthShell';
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword({ token, newPassword });
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err) {
      setError(serverMessage(err, err.message || 'Không đặt lại được mật khẩu'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Đặt lại mật khẩu" subtitle="Tạo mật khẩu mới cho tài khoản của bạn.">

        {!token ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-2">
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">Link không hợp lệ — thiếu mã đặt lại mật khẩu.</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Hãy mở đúng link trong email hoặc yêu cầu gửi lại.</p>
            </div>
            <Link
              to="/forgot-password"
              className={`${AUTH_BUTTON} flex`}
            >
              Yêu cầu link mới
            </Link>
          </div>
        ) : done ? (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-2">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Đặt lại mật khẩu thành công!</p>
            <p className="text-xs text-slate-600 dark:text-slate-400">Đang chuyển về trang đăng nhập...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="reset-new-password" className={AUTH_LABEL}>Mật khẩu mới</label>
              <input
                id="reset-new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={PASSWORD_MIN_LENGTH}
                placeholder={PASSWORD_HINT}
                className={AUTH_INPUT}
                required
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="reset-confirm-password" className={AUTH_LABEL}>Xác nhận mật khẩu</label>
              <input
                id="reset-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={PASSWORD_MIN_LENGTH}
                placeholder="Nhập lại mật khẩu mới"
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
              {loading ? 'Đang xử lý...' : 'Đặt lại mật khẩu'}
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

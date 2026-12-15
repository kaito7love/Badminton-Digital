import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { PASSWORD_MIN_LENGTH, PASSWORD_HINT } from '../../utils/passwordRules';
import { safeInternalPath } from '../../utils/roles';

import AuthShell, { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from './AuthShell';
// Đăng ký bằng số điện thoại. Email để tuỳ chọn — phần lớn khách đặt sân chỉ
// có số, nhưng ai điền email thì sau này lấy lại mật khẩu được qua thư.
export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();
  // Tới đây từ bước "Đặt hàng" (giỏ → đăng nhập → đăng ký) thì đăng ký xong quay
  // lại đúng trang đang dở, như LoginPage — trước đây luôn bị đẩy sang /my-bookings.
  const from = location.state?.from?.pathname || null;
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const change = (e) => setForm((cur) => ({ ...cur, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (form.password !== form.confirm) {
      setError('Hai lần nhập mật khẩu không khớp.');
      return;
    }

    setLoading(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        password: form.password
      });
      // Đăng ký xong là đã đăng nhập — quay lại trang đang dở, không thì sang
      // trang lịch để đặt sân.
      navigate(safeInternalPath(from) || '/my-bookings', { replace: true });
    } catch (err) {
      const detail = err.response?.data?.errors?.[0]?.msg || err.response?.data?.errors?.[0]?.message;
      setError(detail || err.response?.data?.message || err.message || 'Đăng ký không thành công');
    } finally {
      setLoading(false);
    }
  };

  const field = AUTH_INPUT;
  const label = AUTH_LABEL;

  return (
    <AuthShell title="Tạo tài khoản" subtitle="Chỉ cần số điện thoại để đặt sân trực tuyến.">

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className={label} htmlFor="reg-name">Họ và tên</label>
            <input id="reg-name" name="fullName" type="text" required autoFocus
              value={form.fullName} onChange={change} className={field} placeholder="Nguyễn Văn A" />
          </div>

          <div className="space-y-2">
            <label className={label} htmlFor="reg-phone">Số điện thoại</label>
            <input id="reg-phone" name="phone" type="tel" required autoComplete="tel"
              value={form.phone} onChange={change} className={field} placeholder="0903 333 333" />
            <p className="text-[11px] text-slate-600 dark:text-slate-500">Đây cũng là tên đăng nhập của bạn.</p>
          </div>

          <div className="space-y-2">
            <label className={label} htmlFor="reg-email">Email <span className="text-slate-600 dark:text-slate-500 normal-case font-semibold">(không bắt buộc)</span></label>
            <input id="reg-email" name="email" type="email" autoComplete="email"
              value={form.email} onChange={change} className={field} placeholder="de-lay-lai-mat-khau@email.com" />
          </div>

          <div className="space-y-2">
            <label className={label} htmlFor="reg-pass">Mật khẩu</label>
            <input id="reg-pass" name="password" type="password" required minLength={PASSWORD_MIN_LENGTH} autoComplete="new-password"
              value={form.password} onChange={change} className={field} placeholder={PASSWORD_HINT} />
          </div>

          <div className="space-y-2">
            <label className={label} htmlFor="reg-confirm">Nhập lại mật khẩu</label>
            <input id="reg-confirm" name="confirm" type="password" required autoComplete="new-password"
              value={form.confirm} onChange={change} className={field} />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading}
            className={AUTH_BUTTON}>
            {loading ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Đã có tài khoản?{' '}
          <Link to="/login" state={location.state} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Đăng nhập</Link>
        </p>
    </AuthShell>
  );
}

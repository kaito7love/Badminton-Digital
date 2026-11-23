import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { settingService } from '../../services/apiServices';
import InlineNotice from '../../components/InlineNotice';
import { toast } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirmDialog';
import { serverMessage } from '../../utils/serverMessage';
import {
  toForm, validateHours, validateBooking, validateNotification, validateDiscount,
  hoursBody, bookingBody, notificationBody, discountBody, isDirty, stricterExpiryWarning, legacyPeakOverride, DEFAULTS
} from './settingsForm';

// Màn hình Cài đặt chính sách (kế hoạch 62). Mỗi thẻ lưu riêng một khoá qua PUT /settings và chỉ gửi khoá đó,
// nên hai admin sửa hai thẻ khác nhau không ghi đè nhau. Cài đặt dùng chung cả chuỗi chi nhánh.

const inputCls = 'w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const hintCls = 'mt-1 text-xs text-slate-500 dark:text-slate-400';

function Field({ id, label, hint, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/80">
      <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <div className="mt-2 flex items-center gap-2">{children}</div>
      {hint && <p className={hintCls}>{hint}</p>}
    </div>
  );
}

function PolicyCard({ title, subtitle, dirty, busy, error, onSave, onReset, children, testId }) {
  return (
    <section data-testid={testId} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/40 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-slate-950/20 sm:p-6">
      <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      <div className="mt-5 space-y-3">{children}</div>
      <InlineNotice message={error} className="mt-4" />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onSave} disabled={!dirty || busy} className="rounded-2xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? 'Đang lưu...' : 'Lưu thẻ này'}
        </button>
        {dirty && <button type="button" onClick={onReset} disabled={busy} className="text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">Hoàn tác</button>}
        {!dirty && <span className="text-xs text-slate-400 dark:text-slate-500">Chưa có thay đổi</span>}
      </div>
    </section>
  );
}

const SECTIONS = {
  hours: { key: 'operating_hours', validate: validateHours },
  booking: { key: 'booking_policy', validate: validateBooking },
  notification: { key: 'notification_policy', validate: validateNotification },
  discount: { key: 'discount_policy', validate: validateDiscount }
};

export default function SettingsPage() {
  const [settings, setSettings] = useState(null);
  const [saved, setSaved] = useState(null); // dạng ô nhập của dữ liệu đã lưu
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [errors, setErrors] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await settingService.getAll();
      const data = res.data?.data || res.data || {};
      setSettings(data);
      setSaved(toForm(data));
      setForm(toForm(data));
    } catch (err) {
      setLoadError(serverMessage(err, 'Không tải được cài đặt'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="p-8 text-slate-600 dark:text-slate-300">⏳ Đang tải cài đặt...</div>;
  if (loadError) {
    return (
      <div className="space-y-3 p-8">
        <InlineNotice message={loadError} />
        <button type="button" onClick={load} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-700 dark:text-slate-200">Thử lại</button>
      </div>
    );
  }

  const setField = (section, name, value) => setForm((f) => ({ ...f, [section]: { ...f[section], [name]: value } }));
  const dirty = (section) => isDirty(form[section], saved[section]);
  const reset = (section) => { setForm((f) => ({ ...f, [section]: saved[section] })); setErrors((e) => ({ ...e, [section]: null })); };

  const bodyOf = (section) => {
    if (section === 'hours') return hoursBody(form.hours, settings.operating_hours);
    if (section === 'booking') return bookingBody(form.booking);
    if (section === 'notification') return notificationBody(form.notification);
    return discountBody(form.discount);
  };

  const save = async (section) => {
    const problem = SECTIONS[section].validate(form[section]);
    if (problem) { setErrors((e) => ({ ...e, [section]: problem })); return; }
    if (section === 'booking') {
      const warn = stricterExpiryWarning(saved.booking, form.booking);
      if (warn) {
        const ok = await confirmDialog({ title: 'Chính sách mới chặt hơn', message: warn, confirmText: 'Vẫn lưu', danger: true });
        if (!ok) return;
      }
    }
    setBusy(section);
    setErrors((e) => ({ ...e, [section]: null }));
    try {
      const body = bodyOf(section);
      await settingService.update(SECTIONS[section].key, body);
      // Đọc lại từ server để thẻ phản ánh đúng thứ đã lưu (kể cả khi admin khác vừa sửa thẻ khác).
      const res = await settingService.getAll();
      const data = res.data?.data || res.data || {};
      const fresh = toForm(data);
      setSettings(data);
      setSaved((s) => ({ ...s, [section]: fresh[section] }));
      setForm((f) => ({ ...f, [section]: fresh[section] }));
      toast.success('Đã lưu cài đặt');
    } catch (err) {
      setErrors((e) => ({ ...e, [section]: serverMessage(err, 'Lỗi lưu cài đặt') }));
    } finally {
      setBusy(null);
    }
  };

  const num = (section, name, min = 0, max = 1440, step = 1) => (
    <input
      id={`${section}-${name}`}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={step}
      value={form[section][name]}
      onChange={(e) => setField(section, name, e.target.value)}
      className={inputCls}
    />
  );
  const time = (name) => (
    <input id={`hours-${name}`} type="time" value={form.hours[name]} onChange={(e) => setField('hours', name, e.target.value)} className={`${inputCls} !w-full min-w-0 !px-1.5 !text-[13px] sm:!px-3 sm:!text-base [color-scheme:light] dark:[color-scheme:dark]`} />
  );
  const cardProps = (section, testId, title, subtitle) => ({
    testId, title, subtitle, dirty: dirty(section), busy: busy === section, error: errors[section],
    onSave: () => save(section), onReset: () => reset(section)
  });
  const D = DEFAULTS;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-600 dark:text-emerald-400">Settings</p>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">Cài đặt chính sách</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
          Mọi thay đổi có hiệu lực ngay sau khi lưu và <strong>áp dụng cho tất cả chi nhánh</strong>. Mỗi lần lưu đều được ghi vào nhật ký.
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Giá thuê sân đặt riêng cho từng sân — chỉnh ở <Link to="/courts" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">trang Sân</Link>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PolicyCard {...cardProps('hours', 'card-hours', 'Giờ mở cửa & giờ cao điểm', 'Lịch chỉ được đặt trọn trong giờ mở cửa; giờ cao điểm dùng để tính giá sân.')}>
          <div className="grid grid-cols-2 gap-3">
            <Field id="hours-open" label="Mở cửa">{time('open')}</Field>
            <Field id="hours-close" label="Đóng cửa">{time('close')}</Field>
            <Field id="hours-peakStart" label="Cao điểm từ">{time('peakStart')}</Field>
            <Field id="hours-peakEnd" label="Cao điểm đến">{time('peakEnd')}</Field>
          </div>
          {legacyPeakOverride(settings) && (
            <InlineNotice tone="warning" message="Cài đặt giá kiểu cũ đang mang giờ cao điểm riêng và sẽ đè lên giờ cao điểm ở thẻ này." />
          )}
        </PolicyCard>

        <PolicyCard {...cardProps('booking', 'card-booking', 'Chính sách đặt sân', 'Áp dụng cho khách tự đặt; nhân viên đặt tại quầy không bị giới hạn.')}>
          <Field id="booking-maxActivePerCustomer" label="Số lịch đang giữ tối đa mỗi khách" hint={`0 = không giới hạn (mặc định ${D.booking.maxActivePerCustomer}). Chỉ chặn lần đặt mới, không huỷ lịch đã có.`}>
            {num('booking', 'maxActivePerCustomer', 0, 1000)}
          </Field>
          <Field id="booking-pendingExpiryHours" label="Tự huỷ lịch chưa duyệt sau (giờ)" hint={`0 = không tự huỷ (mặc định ${D.booking.pendingExpiryHours}). Lịch do quầy tạo không bao giờ tự huỷ.`}>
            {num('booking', 'pendingExpiryHours', 0, 1440)}
          </Field>
          <Field id="booking-pendingExpireBeforeStartMinutes" label="…và chậm nhất trước giờ chơi (phút)" hint={`Mặc định ${D.booking.pendingExpireBeforeStartMinutes}. Lịch luôn được giữ tối thiểu 15 phút kể từ lúc đặt.`}>
            {num('booking', 'pendingExpireBeforeStartMinutes', 0, 1440)}
          </Field>
          <p className={hintCls}>Ví dụ: khách đặt lúc 08:00 cho 18:00 cùng ngày, quy tắc 24 giờ / 60 phút → lịch chưa duyệt bị huỷ lúc 17:00.</p>
        </PolicyCard>

        <PolicyCard {...cardProps('notification', 'card-notification', 'Thông báo cho khách', 'Thông báo trong ứng dụng luôn được gửi; email là phần thêm.')}>
          <Field id="notification-email" label="Gửi thêm email khi có thay đổi lịch" hint="Chỉ gửi khi hệ thống đã cấu hình SMTP và khách có email.">
            <input id="notification-email" type="checkbox" checked={form.notification.email} onChange={(e) => setField('notification', 'email', e.target.checked)} className="h-5 w-5 accent-emerald-500" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{form.notification.email ? 'Bật' : 'Tắt'}</span>
          </Field>
          <Field id="notification-reminderMinutes" label="Nhắc trước giờ chơi (phút)" hint={`0 = không nhắc lịch (mặc định ${D.notification.reminderMinutes}).`}>
            {num('notification', 'reminderMinutes', 0, 1440)}
          </Field>
        </PolicyCard>

        <PolicyCard {...cardProps('discount', 'card-discount', 'Giảm giá của nhân viên', 'Quản lý chi nhánh và admin không bị giới hạn. Mọi lần giảm tay đều phải ghi lý do.')}>
          <Field id="discount-employeeMaxPercent" label="Nhân viên giảm giá tay tối đa" hint={`Tính trên số tiền khách còn phải trả (mặc định ${D.discount.employeeMaxPercent}%).`}>
            {num('discount', 'employeeMaxPercent', 0, 100, 0.5)}
            <span className="text-lg font-semibold text-slate-900 dark:text-slate-100">%</span>
          </Field>
        </PolicyCard>
      </div>
    </div>
  );
}

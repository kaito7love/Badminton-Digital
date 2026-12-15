import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import { bookingService, notificationService } from '../../services/apiServices';
import InlineNotice from '../../components/InlineNotice';
import { serverMessage } from '../../utils/serverMessage';
import { groupMyBookings, isUpcoming } from './groupMyBookings';
import { NOTIFICATIONS_COUNT_EVENT } from '../../components/site/notificationView';
import { BOOKING_STATUS } from '../../utils/displayLabels';
import { confirmDialog } from '../../utils/confirmDialog';

import { SkeletonRegion, SkeletonList } from '../../components/skeleton/Skeleton';
// Trang của khách hàng, cố tình KHÔNG dùng SidebarLayout: khách không có việc gì
// với thanh điều hướng quản trị, và nhìn thấy "Quản Lý Sân", "Nhân Viên" chỉ tổ
// dẫn họ bấm vào rồi lãnh 403.

// Chữ lấy từ bộ nhãn dùng chung để khách và nhân viên gọi cùng một tên (kế hoạch 79).
const STATUS_META = {
  PENDING: { label: BOOKING_STATUS.pending, cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  CONFIRMED: { label: BOOKING_STATUS.confirmed, cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  COMPLETED: { label: BOOKING_STATUS.completed, cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  CANCELLED: { label: BOOKING_STATUS.cancelled, cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
};

const formatDate = (value) => {
  if (!value) return '';
  const [y, m, d] = String(value).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

const trimSeconds = (t) => (t ? String(t).slice(0, 5) : '');

// Lịch sử dài thì chỉ mở sẵn ngần này dòng, phần còn lại sau nút "Xem thêm".
const HISTORY_PREVIEW = 6;

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const fetchBookings = async () => {
    try {
      setError(null);
      // sort=desc: khách có nhiều lịch vẫn thấy lịch mới nhất, không bị cắt ở 100 lịch cũ nhất.
      const res = await bookingService.getAllBookings({ limit: 100, sort: 'desc' });
      const data = res.data?.data;
      setBookings(Array.isArray(data) ? data : data?.bookings || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không tải được danh sách lịch đặt');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    // Nhắc khi cửa hàng vừa duyệt/huỷ/đổi lịch (kế hoạch 43). Chỉ là gợi ý: lỗi thì bỏ qua.
    notificationService.list({ limit: 1, unread: true })
      .then((res) => setUnreadNotifications(Number(res.data?.data?.unreadCount) || 0))
      .catch(() => {});
    // Số chưa đọc đổi khi đang ở trang này (header hỏi lại định kỳ / khi quay lại tab) thì dòng nhắc theo kịp.
    const onCount = (e) => setUnreadNotifications(Number(e.detail?.unreadCount) || 0);
    window.addEventListener(NOTIFICATIONS_COUNT_EVENT, onCount);
    return () => window.removeEventListener(NOTIFICATIONS_COUNT_EVENT, onCount);
  }, []);

  const handleCancel = async (id) => {
    if (!(await confirmDialog({ title: 'Huỷ lịch đặt', message: 'Huỷ lịch đặt này?', confirmText: 'Huỷ lịch', cancelText: 'Giữ lại', danger: true }))) return;
    setBusyId(id);
    try {
      await bookingService.cancelBooking(id);
      await fetchBookings();
    } catch (err) {
      setNotice(serverMessage(err, 'Huỷ lịch thất bại'));
    } finally {
      setBusyId(null);
    }
  };

  const { upcoming, history } = groupMyBookings(bookings);
  const shownHistory = showAllHistory ? history : history.slice(0, HISTORY_PREVIEW);

  const renderCard = (b) => {
    const status = String(b.status || '').toUpperCase();
    const meta = STATUS_META[status] || { label: status, cls: 'bg-slate-200/60 dark:bg-slate-700/30 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600' };
    const canCancel = isUpcoming(b);

    return (
      <div key={b.id} className="nike-card flex flex-col justify-between gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400">
              📅 {formatDate(b.bookingDate)} • ⏱ {trimSeconds(b.startTime)}–{trimSeconds(b.endTime)}
            </p>
            <h3 className="mt-2 font-kinetic text-lg font-black uppercase tracking-tight text-emerald-700 dark:text-emerald-400">
              🏸 {b.court?.name || `Sân #${b.courtId}`}
            </h3>
          </div>
          <span
            className={`shrink-0 rounded-full border px-3 py-1 font-kinetic text-[10px] font-black uppercase tracking-widest ${meta.cls}`}
          >
            {meta.label}
          </span>
        </div>

        {canCancel && (
          <div className="border-t border-slate-200 dark:border-white/10 pt-3 text-right">
            <button
              onClick={() => handleCancel(b.id)}
              disabled={busyId === b.id}
              className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
            >
              {busyId === b.id ? 'Đang huỷ...' : 'Huỷ lịch này'}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <CustomerLayout
      eyebrow="Lịch đặt của tôi"
      title={
        <>
          LỊCH ĐẶT <span className="text-gradient-nike">SÂN</span>
        </>
      }
      subtitle={
        <>
          Lịch mới đặt ở trạng thái <span className="font-semibold text-amber-700 dark:text-amber-300">chờ xác nhận</span> — nhân viên sẽ
          duyệt trước giờ chơi.
        </>
      }
      action={
        <Link to="/dat-san" className="btn-nike-bolt text-xs">
          + Đặt sân mới
        </Link>
      }
    >
      {loading ? (
        <SkeletonRegion label="Đang tải lịch đặt…"><SkeletonList rows={4} /></SkeletonRegion>
      ) : error ? (
        <p className="py-16 text-center font-bold text-rose-600 dark:text-rose-400">{error}</p>
      ) : bookings.length === 0 ? (
        <div className="nike-card-static p-12 text-center">
          <p className="font-kinetic text-xl font-black uppercase text-slate-900 dark:text-white">Bạn chưa đặt sân lần nào</p>
          <p className="mt-3 text-slate-600 dark:text-slate-400">Chọn khung giờ trên lưới ở trang Đặt sân, hệ thống sẽ giữ chỗ ngay khi còn trống.</p>
          <Link to="/dat-san" className="btn-nike-bolt mt-6 text-xs">
            Đặt sân đầu tiên ⚡
          </Link>
        </div>
      ) : (
        <div className="space-y-10">
          <InlineNotice message={notice} onClose={() => setNotice(null)} />
          {unreadNotifications > 0 && (
            <p
              data-testid="unread-notifications"
              className="rounded-xl border border-amber-600/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-400/40 dark:text-amber-200"
            >
              Bạn có {unreadNotifications} thông báo chưa đọc về lịch đặt.{' '}
              <Link to="/notifications" className="underline">Xem thông báo</Link>
            </p>
          )}

          <section aria-labelledby="my-upcoming">
            <h2 id="my-upcoming" className="mb-4 font-kinetic text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">
              Sắp tới ({upcoming.length})
            </h2>
            {upcoming.length === 0 ? (
              <p className="nike-card-static p-6 text-sm text-slate-600 dark:text-slate-400">
                Chưa có lịch nào sắp tới. <Link to="/dat-san" className="font-bold text-emerald-700 hover:underline dark:text-emerald-400">Đặt sân ngay</Link>
              </p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map(renderCard)}</div>
            )}
          </section>

          {history.length > 0 && (
            <section aria-labelledby="my-history">
              <h2 id="my-history" className="mb-4 font-kinetic text-sm font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">
                Lịch sử ({history.length})
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shownHistory.map(renderCard)}</div>
              {history.length > HISTORY_PREVIEW && (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((v) => !v)}
                    className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    {showAllHistory ? 'Thu gọn lịch sử' : `Xem thêm ${history.length - HISTORY_PREVIEW} lịch`}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </CustomerLayout>
  );
}

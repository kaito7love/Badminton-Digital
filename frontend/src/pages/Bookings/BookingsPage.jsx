import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal, Badge, Pagination } from '../../components/UIComponents';
import { bookingService, courtService, customerService } from '../../services/apiServices';
import { connectRealtimeStream } from '../../services/realtimeClient';
import { useBranch } from '../../contexts/BranchContext';
import { todayInZone } from '../../utils/datetime';
import { isValidPhone, normalizePhone, sameName } from '../../utils/phone';
import InlineNotice from '../../components/InlineNotice';
import { serverMessage } from '../../utils/serverMessage';
import { confirmDialog } from '../../utils/confirmDialog';
import { bookingStatusLabel, formatBookingDate, formatTimeRange, BOOKING_STATUS } from '../../utils/displayLabels';
import { useAuth } from '../../contexts/AuthContext';
import { roleOf } from '../../utils/roles';
import { STATUSES, readFilters, writeFilters, toQuery, matchesSearch, isFiltered } from './bookingFilters';
import StaffDayBoard from './components/StaffDayBoard';
import FormSlotPicker from './components/FormSlotPicker';

import { AdminPageSkeleton } from '../../components/skeleton/Skeleton';
export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [courts, setCourts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Kế hoạch 79 đợt 3: "Danh sách" (có bộ lọc) | "Lịch ngày" (lưới giờ trống, thay khung chữ "Lịch tuần" chưa làm).
  const [viewMode, setViewMode] = useState('list');
  // Lỗi thao tác hiện thành banner trong trang (không dùng alert); lỗi lưu lịch hiện trong modal để không mất dữ liệu đang gõ.
  const [notice, setNotice] = useState(null);
  const [noticeTone, setNoticeTone] = useState('error');
  const [modalError, setModalError] = useState(null);
  // Khách có sẵn khớp SĐT đang gõ trong form tạo lịch (kế hoạch 42, F5): { id, fullName, phone } | null.
  const [phoneMatch, setPhoneMatch] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('live');
  const { selectedBranchId, activeTimezone } = useBranch() || {};
  const { user } = useAuth() || {};
  // Chi nhánh của lưới giờ: admin theo chi nhánh đang chọn, các vai khác là chi nhánh của chính họ.
  const dayBranchId = (roleOf(user) === 'admin' ? selectedBranchId : null) || user?.employee?.branchId || selectedBranchId || undefined;
  const today = todayInZone(activeTimezone);
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams, today);
  const filterKey = `${filters.date}|${filters.status}|${filters.courtId}`;
  const setFilters = (patch) => {
    setPage(1);
    setSearchParams(writeFilters({ ...filters, ...patch }, today), { replace: true });
  };
  const [dayDate, setDayDate] = useState(today);
  const [boardReload, setBoardReload] = useState(0);
  const showNotice = (message, tone = 'error') => {
    setNoticeTone(tone);
    setNotice(message);
  };

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [formData, setFormData] = useState({
    customerName: '',
    customerPhone: '',
    courtId: '',
    bookingDate: '',
    startTime: '08:00',
    endTime: '09:00',
  });

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const fetchBookings = async (targetPage = page) => {
    try {
      const res = await bookingService.getAllBookings(toQuery(filtersRef.current, targetPage));
      const data = res.data?.data || res.data || [];
      setBookings(Array.isArray(data) ? data : []);
      setMeta(res.data?.meta || null);
    } catch (err) {
      setError(err.message || 'Không tải được danh sách đặt sân');
    }
  };

  const fetchCourts = async () => {
    try {
      const res = await courtService.getAllCourts();
      const data = res.data?.data || res.data || [];
      setCourts(Array.isArray(data) ? data : []);
    } catch { /* non-critical */ }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchBookings(1), fetchCourts()]);
      setLoading(false);
    };
    init();
  }, []);

  // Đổi trang hoặc đổi bộ lọc (ngày / trạng thái / sân): tải lại. Lần đầu đã do init() tải.
  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; return; }
    fetchBookings(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterKey]);

  // Đồng bộ realtime (F6): khách đặt/huỷ ở nơi khác thì danh sách tự tải lại, không cần F5. Nhận sự kiện = tải lại
  // TRANG HIỆN TẠI (không ráp state từ payload). Đang mở form thì hoãn tới khi đóng, để không làm mất dữ liệu đang gõ.
  const pageRef = useRef(page);
  const modalOpenRef = useRef(false);
  const refreshPendingRef = useRef(false);
  pageRef.current = page;
  modalOpenRef.current = isModalOpen;

  useEffect(() => {
    const refresh = () => {
      if (modalOpenRef.current) {
        refreshPendingRef.current = true;
        return;
      }
      fetchBookings(pageRef.current);
      setBoardReload((n) => n + 1);
    };
    const close = connectRealtimeStream({
      branchId: selectedBranchId,
      onEvent: (eventName) => {
        if (eventName === 'booking:changed') refresh();
      },
      onReconnect: refresh,
      onStatusChange: setRealtimeStatus
    });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      close();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedBranchId]);

  useEffect(() => {
    if (!isModalOpen && refreshPendingRef.current) {
      refreshPendingRef.current = false;
      fetchBookings(pageRef.current);
    }
  }, [isModalOpen]);

  // `prefill` từ tab Lịch ngày: sân, ngày, giờ đã chọn trên lưới.
  const handleOpenAddModal = (prefill = null) => {
    setEditingBooking(null);
    setModalError(null);
    setPhoneMatch(null);
    setFormData({
      customerName: '',
      customerPhone: '',
      courtId: prefill?.courtId ? String(prefill.courtId) : filters.courtId || (courts[0]?.id ? String(courts[0].id) : ''),
      // Theo múi giờ chi nhánh — cắt toISOString() ra ngày hôm trước trong khoảng 00:00–07:00 giờ Việt Nam.
      bookingDate: prefill?.bookingDate || filters.date || todayInZone(activeTimezone),
      startTime: prefill?.startTime || '08:00',
      endTime: prefill?.endTime || '09:00',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (b) => {
    setEditingBooking(b);
    setModalError(null);
    setPhoneMatch(null);
    setFormData({
      customerName: b.customer?.fullName || '',
      customerPhone: b.customer?.phone || '',
      courtId: String(b.courtId || b.court?.id || ''),
      bookingDate: b.bookingDate || b.date || '',
      startTime: (b.startTime || '08:00').slice(0, 5),
      endTime: (b.endTime || '09:00').slice(0, 5),
    });
    setIsModalOpen(true);
  };

  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const schedule = {
        courtId: parseInt(formData.courtId),
        bookingDate: formData.bookingDate,
        startTime: formData.startTime,
        endTime: formData.endTime,
      };

      if (editingBooking) {
        // Đổi lịch chỉ đổi sân/ngày/giờ — backend trả 400 nếu gửi thêm trường khác.
        await bookingService.updateBooking(editingBooking.id, schedule);
      } else {
        const res = await bookingService.createBooking({
          ...schedule,
          customerName: formData.customerName,
          customerPhone: formData.customerPhone,
        });
        // Lịch vừa gắn vào hồ sơ có sẵn theo SĐT: nói rõ cho nhân viên, nhất là khi tên gõ khác tên đã lưu (F5).
        const match = res?.data?.data?.customerMatch;
        if (match?.nameDiffers) {
          showNotice(`Đã tạo lịch và gắn vào khách "${match.fullName}" (khớp SĐT). Tên bạn gõ khác tên đã lưu — nếu nhập nhầm SĐT hãy huỷ lịch rồi tạo lại.`, 'warning');
        } else if (match) {
          showNotice(`Đã tạo lịch và gắn vào khách "${match.fullName}" (khớp SĐT).`, 'success');
        }
      }

      await fetchBookings();
      setBoardReload((n) => n + 1);
      setIsModalOpen(false);
    } catch (err) {
      setModalError(serverMessage(err, 'Lỗi lưu lịch đặt sân'));
    } finally {
      setSaving(false);
    }
  };

  // Rời ô SĐT: tra khách có sẵn khớp đúng số này để nhân viên thấy lịch sẽ gắn vào hồ sơ nào TRƯỚC khi lưu (F5).
  const lookupPhone = async () => {
    const phone = normalizePhone(formData.customerPhone);
    if (editingBooking || !phone || !isValidPhone(phone)) {
      setPhoneMatch(null);
      return;
    }
    try {
      const res = await customerService.getAllCustomers({ search: phone, limit: 10 });
      const list = res.data?.data;
      const rows = Array.isArray(list) ? list : list?.items || list?.customers || list?.rows || [];
      const hit = rows.find((c) => normalizePhone(c.phone) === phone);
      setPhoneMatch(hit ? { id: hit.id, fullName: hit.fullName, phone: hit.phone } : null);
    } catch {
      setPhoneMatch(null); // tra cứu chỉ là gợi ý — lỗi thì thôi, việc lưu vẫn có chốt chặn ở server
    }
  };

  const handleCancelBooking = async (id) => {
    if (!(await confirmDialog({ title: 'Huỷ đặt sân', message: 'Bạn có chắc muốn huỷ đặt sân này?', confirmText: 'Huỷ lịch', cancelText: 'Giữ lại', danger: true }))) return;
    try {
      await bookingService.cancelBooking(id);
      await fetchBookings();
    } catch (err) {
      showNotice(serverMessage(err, 'Lỗi huỷ đặt sân'));
    }
  };

  const handleConfirmBooking = async (id) => {
    try {
      await bookingService.confirmBooking(id);
      await fetchBookings();
    } catch (err) {
      showNotice(serverMessage(err, 'Lỗi xác nhận đặt sân'));
    }
  };

  // Tìm theo SĐT/tên chỉ trong ngày đang xem (đã tải cả ngày); API chưa có tham số tìm.
  const shown = filters.date && filters.q ? bookings.filter((b) => matchesSearch(b, filters.q)) : bookings;
  const filterInput = 'min-h-[44px] lg:min-h-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white';
  const filterBtn = 'min-h-[44px] lg:min-h-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
  const cardBtn = (tone) => `min-h-[44px] lg:min-h-[36px] rounded-lg px-3 hover:bg-slate-200/70 dark:hover:bg-slate-800 ${tone}`;

  if (loading) return <AdminPageSkeleton variant="list" label="Đang tải lịch đặt sân…" action />;
  if (error) return <div className="p-8 text-rose-600 dark:text-rose-400 font-semibold">❌ Lỗi: {error}</div>;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Quản lý đặt sân</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">Lịch khách đặt online và tại quầy: duyệt, đổi giờ hoặc huỷ.</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div role="tablist" aria-label="Cách xem" className="flex shrink-0 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80 p-1">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`min-h-[44px] lg:min-h-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${viewMode === 'list' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
            >
              Danh sách
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendar'}
              onClick={() => { setDayDate(filters.date || today); setViewMode('calendar'); }}
              className={`min-h-[44px] lg:min-h-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${viewMode === 'calendar' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
            >
              Lịch ngày
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleOpenAddModal()}
            className="min-h-[44px] shrink-0 whitespace-nowrap rounded-2xl bg-gradient-to-r from-emerald-500 to-lime-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-emerald-500/20 hover:brightness-110 transition"
          >
            + Tạo lịch đặt
          </button>
        </div>
      </div>

      {realtimeStatus === 'reconnecting' && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
          Đang kết nối lại để cập nhật tự động… danh sách có thể chưa mới nhất.
        </p>
      )}
      <InlineNotice message={notice} tone={noticeTone} onClose={() => setNotice(null)} />

      {viewMode === 'list' ? (
        <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/80 p-4 sm:p-6 md:p-8 shadow-2xl backdrop-blur-xl space-y-5">
          {/* Bộ lọc (kế hoạch 79 đợt 3): mặc định hôm nay; nằm trên địa chỉ nên tải lại trang không mất. */}
          <div className="flex flex-wrap items-end gap-3" role="search" aria-label="Lọc lịch đặt">
            <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              Ngày
              <div className="flex gap-2">
                <input
                  type="date"
                  value={filters.date}
                  onChange={(e) => setFilters({ date: e.target.value || today })}
                  className={filterInput}
                />
                <button type="button" onClick={() => setFilters({ date: today })} disabled={filters.date === today} className={filterBtn}>Hôm nay</button>
                <button type="button" onClick={() => setFilters({ date: '', q: '' })} disabled={!filters.date} className={filterBtn}>Mọi ngày</button>
              </div>
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              Trạng thái
              <select value={filters.status} onChange={(e) => setFilters({ status: e.target.value })} className={filterInput}>
                <option value="">Tất cả</option>
                {STATUSES.map((st) => <option key={st} value={st}>{BOOKING_STATUS[st]}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              Sân
              <select value={filters.courtId} onChange={(e) => setFilters({ courtId: e.target.value })} className={filterInput}>
                <option value="">Tất cả sân</option>
                {courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              Tìm SĐT hoặc tên khách
              <input
                type="search"
                value={filters.q}
                disabled={!filters.date}
                onChange={(e) => setFilters({ q: e.target.value })}
                placeholder={filters.date ? 'Vd: 0909 hoặc Nam' : 'Chọn một ngày để tìm'}
                className={`${filterInput} w-full disabled:cursor-not-allowed disabled:opacity-60`}
              />
            </label>
            {isFiltered(filters, today) && (
              <button type="button" onClick={() => setFilters({ date: today, status: '', courtId: '', q: '' })} className="pb-2 text-xs font-bold text-emerald-700 underline hover:no-underline dark:text-emerald-300">
                Xoá bộ lọc
              </button>
            )}
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
            {filters.date ? <>Lịch ngày <strong className="text-slate-900 dark:text-white">{formatBookingDate(filters.date)}</strong>, theo giờ chơi</> : 'Mọi ngày, mới nhất trước'}
            {' · '}{shown.length}{filters.date && filters.q ? ` / ${bookings.length}` : meta?.total != null && !filters.date ? ` / ${meta.total}` : ''} lịch
          </p>

          {shown.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-slate-600 dark:text-slate-400 font-medium">
                {isFiltered(filters, today) || filters.date
                  ? 'Không có lịch nào khớp bộ lọc ở chi nhánh này.'
                  : 'Chi nhánh này chưa có lịch đặt sân nào.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {isFiltered(filters, today) && (
                  <button type="button" onClick={() => setFilters({ date: today, status: '', courtId: '', q: '' })} className={filterBtn}>Xoá bộ lọc</button>
                )}
                <button type="button" onClick={() => handleOpenAddModal()} className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400">+ Tạo lịch đặt</button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {shown.map((b) => {
                const status = (b.status || '').toUpperCase();
                const statusText = bookingStatusLabel(b.status);
                const courtName = b.court?.name || b.courtName || `Sân #${b.courtId}`;
                const customerName = b.customer?.fullName || 'Khách vãng lai';
                const phone = b.customer?.phone || '';
                const date = formatBookingDate(b.bookingDate || b.date);
                const time = b.startTime && b.endTime ? formatTimeRange(b.startTime, b.endTime) : '';

                return (
                  <div key={b.id} className="rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800/80 dark:bg-slate-950/80 p-6 flex flex-col justify-between space-y-4 hover:border-emerald-500/40 transition">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{filters.date ? time : `${date} · ${time}`}</span>
                        <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{customerName}</h3>
                        {phone && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{phone}</p>}
                      </div>
                      <Badge variant={status === 'CONFIRMED' ? 'emerald' : status === 'COMPLETED' ? 'sky' : status === 'PENDING' ? 'amber' : 'rose'}>
                        {statusText}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-4 border-t border-slate-200 dark:border-slate-800/80">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{courtName}</span>
                      <div className="flex gap-1 font-bold">
                        {status !== 'CANCELLED' && status !== 'COMPLETED' && (
                          <button type="button" onClick={() => handleOpenEditModal(b)} className={cardBtn('text-sky-700 dark:text-sky-400')}>Đổi lịch</button>
                        )}
                        {status === 'PENDING' && (
                          <button type="button" onClick={() => handleConfirmBooking(b.id)} className={cardBtn('text-emerald-700 dark:text-emerald-400')}>Duyệt</button>
                        )}
                        {status !== 'CANCELLED' && status !== 'COMPLETED' && (
                          <button type="button" onClick={() => handleCancelBooking(b.id)} className={cardBtn('text-rose-700 dark:text-rose-400')}>Huỷ</button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {!filters.date && <Pagination meta={meta} onPageChange={setPage} itemLabel="lượt đặt sân" />}
          {filters.date && meta?.total > bookings.length && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Ngày này có {meta.total} lịch, trang đang hiện {bookings.length} lịch đầu. Lọc thêm theo sân hoặc trạng thái để xem hết.
            </p>
          )}
        </div>
      ) : (
        <StaffDayBoard
          date={dayDate}
          onDateChange={setDayDate}
          today={today}
          branchId={dayBranchId}
          reloadKey={boardReload}
          onCreate={(prefill) => handleOpenAddModal(prefill)}
          onShowList={(d) => { setFilters({ date: d, status: '', courtId: '', q: '' }); setViewMode('list'); }}
        />
      )}

      {/* Modal Thêm / Sửa Đặt Sân */}
      <Modal
        isOpen={isModalOpen}
        busy={saving}
        onClose={() => setIsModalOpen(false)}
        title={editingBooking ? `Đổi lịch #${editingBooking.id}` : 'Tạo lịch đặt sân'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Tên khách hàng *</label>
            <input
              type="text"
              required={!editingBooking}
              disabled={Boolean(editingBooking)}
              value={formData.customerName}
              onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-4 py-3 text-sm focus:border-emerald-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              placeholder="Nguyễn Văn A"
            />
            {editingBooking && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Đổi lịch chỉ đổi được sân, ngày và giờ. Muốn đổi khách, hãy huỷ lịch này rồi tạo lịch mới.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Số điện thoại *</label>
              <input
                type="text"
                required={!editingBooking}
                disabled={Boolean(editingBooking)}
                value={formData.customerPhone}
                onChange={(e) => {
                  setPhoneMatch(null);
                  setFormData({ ...formData, customerPhone: e.target.value });
                }}
                onBlur={lookupPhone}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-4 py-3 text-sm focus:border-emerald-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                placeholder="090XXXXXXX"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Chọn Sân *</label>
              <select
                value={formData.courtId}
                onChange={(e) => setFormData({ ...formData, courtId: e.target.value })}
                required
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-4 py-3 text-sm focus:border-emerald-400 focus:outline-none"
              >
                <option value="">-- Chọn sân --</option>
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Ngày chơi *</label>
              <input
                type="date"
                required
                value={formData.bookingDate}
                onChange={(e) => setFormData({ ...formData, bookingDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-3 py-2.5 text-xs focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Bắt đầu *</label>
              <input
                type="time"
                required
                value={formData.startTime}
                onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-3 py-2.5 text-xs focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Kết thúc *</label>
              <input
                type="time"
                required
                value={formData.endTime}
                onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white px-3 py-2.5 text-xs focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <FormSlotPicker
            date={formData.bookingDate}
            courtId={formData.courtId}
            branchId={dayBranchId}
            startTime={formData.startTime}
            endTime={formData.endTime}
            editing={Boolean(editingBooking)}
            onPick={(startTime, endTime) => setFormData((f) => ({ ...f, startTime, endTime }))}
          />

          {phoneMatch && !editingBooking && (
            <p
              data-testid="phone-match"
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                formData.customerName.trim() && !sameName(formData.customerName, phoneMatch.fullName)
                  ? 'border-amber-600/40 bg-amber-500/10 text-amber-900 dark:border-amber-400/40 dark:text-amber-200'
                  : 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-300'
              }`}
            >
              Khớp khách <strong>{phoneMatch.fullName}</strong> ({phoneMatch.phone}).
              {formData.customerName.trim() && !sameName(formData.customerName, phoneMatch.fullName)
                ? ' Tên bạn gõ khác tên đã lưu — lịch sẽ gắn vào hồ sơ này. Kiểm lại SĐT?'
                : ' Lịch sẽ gắn vào hồ sơ này.'}
            </p>
          )}

          <InlineNotice message={modalError} onClose={() => setModalError(null)} />

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {saving ? 'Đang lưu…' : editingBooking ? 'Cập nhật lịch' : 'Lưu lịch đặt'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

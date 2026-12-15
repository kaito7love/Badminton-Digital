import React, { useEffect, useState } from 'react';
import useDayAvailability from '../../Booking/useDayAvailability';
import useCompactLayout from '../../Booking/useCompactLayout';
import CourtGrid from '../../Booking/components/CourtGrid';
import PhoneGrid from '../../Booking/components/PhoneGrid';
import Legend from '../../Booking/components/Legend';
import { LoadingBoard, ErrorBoard, NoCourtsBoard } from '../../Booking/components/BoardStates';
import { tapSlot, hintText, reconcileSelection, lostText, summarize } from '../../Booking/lib/daySelection';
import { dayStatus } from '../../Booking/lib/gridModel';
import { formatBookingDate, formatMoney } from '../../../utils/displayLabels';
import { shiftDate } from '../bookingFilters';

// Nhân viên không bị giới hạn 3 giờ như khách (server không chặn): cho chọn tới hết ngày.
export const STAFF_MAX_HOURS = 18;

/**
 * Tab "Lịch ngày" của nhân viên (kế hoạch 79 đợt 3; thay khung chữ "Lịch tuần" chưa làm).
 * Dùng lại đúng lưới của trang khách `/dat-san` (`GET /public/availability/day`: chỉ trạng thái ô, không có dữ liệu khách).
 * Chạm ô trống (chạm thêm ô cùng sân để kéo dài) → "Tạo lịch" mở form đã điền sẵn sân, ngày, giờ.
 *
 * Lưới cố ý chặt hơn server một bậc: khung đã bắt đầu hiện "Đã qua". Khách tới chơi ngay thì nhân viên mở sân ở
 * Quản lý sân, hoặc gõ giờ trong form tạo lịch.
 */
export default function StaffDayBoard({ date, onDateChange, today, branchId, reloadKey, onCreate, onShowList }) {
  const compact = useCompactLayout();
  const { day, loading, error, reload, refresh } = useDayAvailability({ date, branchId });
  const [selection, setSelection] = useState(null);
  const [hint, setHint] = useState('');
  const [courtTab, setCourtTab] = useState(null);

  // Có lịch đổi ở nơi khác (SSE booking:changed): tải ngầm, giữ lưới.
  useEffect(() => {
    if (reloadKey) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => { setSelection(null); setHint(''); }, [date, branchId]);
  useEffect(() => {
    if (!day || !selection) return;
    const { selection: next, lost } = reconcileSelection(selection, day);
    if (next !== selection) {
      setSelection(next || null);
      if (lost) setHint(lostText(lost));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const status = day ? dayStatus(day) : null;
  const courts = day?.courts || [];
  const phoneCourt = courts.find((c) => c.id === courtTab) || courts.find((c) => c.bookable) || courts[0] || null;
  const selectedCourt = selection ? courts.find((c) => c.id === selection.courtId) : null;
  const summary = summarize(selectedCourt, selection);

  const onTap = (court, slot) => {
    const result = tapSlot({ selection, court, slot, maxHours: STAFF_MAX_HOURS });
    setSelection(result.selection);
    setHint(result.hint ? hintText(result.hint) : '');
  };

  const dayBtn = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

  return (
    <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800/80 dark:bg-slate-900/80 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={dayBtn} onClick={() => onDateChange(shiftDate(date, -1))} aria-label="Ngày trước">‹</button>
        <label className="sr-only" htmlFor="staff-day-date">Ngày</label>
        <input
          id="staff-day-date"
          type="date"
          value={date}
          onChange={(e) => e.target.value && onDateChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <button type="button" className={dayBtn} onClick={() => onDateChange(shiftDate(date, 1))} aria-label="Ngày sau">›</button>
        <button type="button" className={dayBtn} disabled={date === today} onClick={() => onDateChange(today)}>Hôm nay</button>
        <strong className="ml-1 text-sm text-slate-900 dark:text-white">{formatBookingDate(date)}</strong>
        <button type="button" onClick={() => onShowList(date)} className="ml-auto text-sm font-bold text-emerald-700 underline hover:no-underline dark:text-emerald-300">
          Xem danh sách lịch ngày này
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <Legend />
        <p role="status" className={`text-sm font-semibold ${hint ? 'text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>
          {hint || 'Chạm ô trống để chọn giờ bắt đầu, chạm thêm một ô cùng sân để kéo dài.'}
        </p>
      </div>

      {/* Thanh hành động nằm TRÊN lưới, không dính đáy (cùng lý do với /dat-san). */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/60">
        {summary ? (
          <>
            <span className="text-sm text-slate-700 dark:text-slate-200">
              <strong className="text-slate-900 dark:text-white">{summary.courtName}</strong> · {summary.label} ({summary.hours} giờ) · tạm tính {formatMoney(summary.total)}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setSelection(null); setHint(''); }} className="rounded-xl px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800">Bỏ chọn</button>
              <button
                type="button"
                onClick={() => onCreate({ courtId: selection.courtId, bookingDate: date, startTime: selection.startTime, endTime: selection.endTime })}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-black text-slate-950 hover:bg-emerald-400"
              >
                Tạo lịch cho khung này
              </button>
            </div>
          </>
        ) : (
          <span className="text-sm text-slate-600 dark:text-slate-400">Chưa chọn khung giờ.</span>
        )}
      </div>

      <section aria-label="Lịch sân theo giờ">
        {loading && <LoadingBoard />}
        {!loading && error && <ErrorBoard message={error} onRetry={reload} />}
        {!loading && !error && day && status === 'no-courts' && <NoCourtsBoard />}
        {!loading && !error && day && status !== 'no-courts' && (
          compact ? (
            <PhoneGrid day={day} courtId={phoneCourt?.id} onCourt={setCourtTab} selection={selection} onTap={onTap} />
          ) : (
            <CourtGrid day={day} selection={selection} onTap={onTap} />
          )
        )}
      </section>
    </div>
  );
}

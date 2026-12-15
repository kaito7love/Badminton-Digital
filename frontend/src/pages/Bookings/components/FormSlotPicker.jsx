import React, { useState } from 'react';
import useDayAvailability from '../../Booking/useDayAvailability';
import { tapSlot, hintText, isSelected } from '../../Booking/lib/daySelection';
import { BOOKED_STRIPES, cellClass } from '../../Booking/components/cellStyles';
import { formatClock } from '../../../utils/displayLabels';
import { STAFF_MAX_HOURS } from './StaffDayBoard';

import { Bone, SkeletonRegion } from '../../../components/skeleton/Skeleton';
const WORD = { booked: 'Kín', passed: 'Qua', maintenance: 'Bảo trì' };

/**
 * Dải giờ của MỘT sân trong ngày đang chọn, nằm ngay trong form tạo/đổi lịch (kế hoạch 79 đợt 3, báo cáo 78 P0-6):
 * nhân viên thấy giờ nào còn trống trước khi bấm lưu, thay vì gõ giờ rồi mới biết trùng.
 * Chạm ô trống = chọn giờ đó; chạm thêm ô sau = kéo dài. Ô giờ vẫn gõ tay được (vd khung lẻ 30 phút); server
 * vẫn là chỗ kiểm tra cuối cùng.
 */
export default function FormSlotPicker({ date, courtId, branchId, startTime, endTime, editing, onPick }) {
  const { day, loading, error, reload } = useDayAvailability({ date, branchId });
  const [hint, setHint] = useState('');
  const court = day?.courts?.find((c) => String(c.id) === String(courtId));
  const selection = court && startTime && endTime
    ? { courtId: court.id, startTime: formatClock(startTime), endTime: formatClock(endTime) }
    : null;

  if (!date || !courtId) return null;
  const box = 'rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60';
  if (loading) return (
    <SkeletonRegion label="Đang tải giờ trống…" className={`${box} flex gap-1.5 overflow-hidden`}>
      {Array.from({ length: 8 }, (_, i) => <Bone key={i} className="h-11 w-14 shrink-0" />)}
    </SkeletonRegion>
  );
  if (error) {
    return (
      <p className={`${box} text-xs text-rose-700 dark:text-rose-300`}>
        Chưa tải được giờ trống. <button type="button" onClick={reload} className="font-bold underline">Thử lại</button>
      </p>
    );
  }
  if (!court) return <p className={`${box} text-xs text-slate-500`}>Sân này không có trên lịch đặt online (có thể đã ngừng dùng).</p>;
  if (!court.bookable) return <p className={`${box} text-xs font-semibold text-amber-800 dark:text-amber-300`}>Sân đang bảo trì, không nhận đặt.</p>;

  const onTap = (slot) => {
    const result = tapSlot({ selection, court, slot, maxHours: STAFF_MAX_HOURS });
    setHint(result.hint ? hintText(result.hint) : '');
    if (result.selection) onPick(result.selection.startTime, result.selection.endTime);
  };

  return (
    <div className={box}>
      <p className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">
        Giờ trống của {court.name} — chạm để chọn, chạm thêm ô sau để kéo dài
      </p>
      <div role="group" aria-label={`Giờ trống của ${court.name}`} className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
        {court.slots.map((slot) => {
          const selected = isSelected(selection, court, slot);
          const free = slot.state === 'free';
          return (
            <button
              key={slot.start}
              type="button"
              disabled={!free}
              aria-pressed={selected}
              aria-label={`${slot.start}–${slot.end}${free ? (slot.peak ? ', trống, giờ cao điểm' : ', trống') : `, ${WORD[slot.state] || slot.state}`}`}
              onClick={() => onTap(slot)}
              className={`h-11 rounded-lg text-xs font-bold ${cellClass(slot, selected)}`}
              style={slot.state === 'booked' && !selected ? BOOKED_STRIPES : undefined}
            >
              {slot.start.slice(0, 2)}
            </button>
          );
        })}
      </div>
      <p role="status" className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
        {hint || (editing ? 'Ô của chính lịch đang sửa hiện là "Kín". Ô "Qua" là giờ đã bắt đầu.' : 'Ô "Qua" là giờ đã bắt đầu — khách tới chơi ngay thì gõ giờ tay hoặc mở sân ở Quản lý sân.')}
      </p>
    </div>
  );
}

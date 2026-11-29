import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { PROGRESS_DELAY_MS, pageLoadStore } from './pageLoadStore';

/**
 * Vạch mảnh trên cùng màn hình khi đang tải mã của trang mới quá PROGRESS_DELAY_MS (kế hoạch 66, lớp A).
 * Trong lúc đó trang cũ vẫn hiện nguyên (router chạy trong startTransition), nên cần dấu hiệu "đã nhận cú bấm".
 */
export default function RouteProgressBar({ store = pageLoadStore }) {
  const pending = useSyncExternalStore(store.subscribe, store.getPending, store.getPending);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (pending === 0) {
      setVisible(false);
      return undefined;
    }
    const timer = setTimeout(() => setVisible(true), PROGRESS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  if (!visible) return null;
  return (
    <div
      role="progressbar"
      aria-label="Đang tải trang"
      data-testid="route-progress"
      className="route-progress pointer-events-none fixed inset-x-0 top-0 z-[1000] h-[3px] overflow-hidden"
    >
      <div className="route-progress-bar h-full w-1/3 bg-emerald-500" />
    </div>
  );
}

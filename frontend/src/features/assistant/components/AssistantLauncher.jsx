import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import ErrorBoundary from '../../../components/ErrorBoundary';
import Portal from '../../../pages/Booking/components/Portal';
import { getAssistantStatus } from '../api/assistantApi';

// Nút nổi "Trợ lý" trong khu vực nhân viên (kế hoạch 77). Nằm trong bundle chính nhưng rất nhỏ: chỉ hỏi /assistant/status
// một lần; khung chat là chunk riêng, chỉ tải khi bấm mở lần đầu. Trợ lý tắt (chưa cấu hình) → không hiện gì.
// Khung chat lỗi JS → error boundary gọn trong khung, trang đang làm việc không bị ảnh hưởng.
// `lazy()` trực tiếp (không qua lazyPage): đây là một khung nổi, không phải trang — không nên bật thanh tiến trình chuyển trang.
const AssistantPanel = lazy(() => import('./AssistantPanel'));

export default function AssistantLauncher({ user, role }) {
  const [status, setStatus] = useState(null);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  useEffect(() => {
    let alive = true;
    getAssistantStatus()
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus(null));
    return () => {
      alive = false;
    };
  }, []);

  if (!status || !status.enabled) return null;

  const close = () => {
    setOpen(false);
    // Trả tiêu điểm về nút mở (người dùng bàn phím không bị lạc).
    setTimeout(() => buttonRef.current && buttonRef.current.focus(), 0);
  };

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="fixed bottom-24 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/50 md:bottom-6 md:right-6 dark:border-emerald-400/30 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
        >
          <span aria-hidden="true" className="text-base leading-none">✦</span>
          Trợ lý
        </button>
      )}
      {open && (
        <Portal>
          <ErrorBoundary fullScreen={false}>
            <Suspense fallback={null}>
              <AssistantPanel user={user} role={role} available={status.available} onClose={close} />
            </Suspense>
          </ErrorBoundary>
        </Portal>
      )}
    </>
  );
}

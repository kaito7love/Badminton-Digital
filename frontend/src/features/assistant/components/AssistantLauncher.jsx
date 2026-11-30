import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import ErrorBoundary from '../../../components/ErrorBoundary';
import Portal from '../../../pages/Booking/components/Portal';
import { getAssistantStatus } from '../api/assistantApi';

// Nút nổi "Trợ lý" (kế hoạch 77). Nằm trong bundle chính nhưng rất nhỏ: chỉ hỏi /assistant/status (nhớ 60 giây cho cả trang —
// header bên khách dựng lại theo từng trang); khung chat là chunk riêng, chỉ tải khi bấm mở lần đầu. Trợ lý tắt → không hiện gì.
// Khung chat lỗi JS → error boundary gọn trong khung, trang đang làm việc không bị ảnh hưởng.
// `lazy()` trực tiếp (không qua lazyPage): đây là một khung nổi, không phải trang — không nên bật thanh tiến trình chuyển trang.
//
// Hai chỗ đặt:
//  - `staff` (đợt 1, SidebarLayout): nút nằm TRONG khối z-10 của bàn làm việc để hộp thoại z-50 của trang che được nút;
//  - `customer` (đợt 2, SiteHeader): nút dựng ở body (Portal) — <main> của khung khách là `relative z-10` và chân trang vẽ đè mọi
//    thứ `fixed` bên trong nó; đặt cao hơn nút "lên đầu trang" (bottom-20 / lg:bottom-8, cùng cạnh phải) và thanh tab dưới.
const AssistantPanel = lazy(() => import('./AssistantPanel'));

const STATUS_TTL_MS = 60000;
let statusCache = { at: 0, promise: null };
const loadStatus = () => {
  if (!statusCache.promise || Date.now() - statusCache.at > STATUS_TTL_MS) {
    statusCache = { at: Date.now(), promise: getAssistantStatus().catch(() => null) };
  }
  return statusCache.promise;
};

const BUTTON_BASE =
  'fixed z-40 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/50 dark:border-emerald-400/30 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400';
const POSITION = {
  staff: 'bottom-24 right-4 md:bottom-6 md:right-6',
  customer: 'bottom-36 right-5 lg:bottom-28 lg:right-8'
};

export default function AssistantLauncher({ user, role, variant = 'staff' }) {
  const [status, setStatus] = useState(null);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  useEffect(() => {
    let alive = true;
    loadStatus().then((s) => alive && setStatus(s));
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

  const button = !open && (
    <button ref={buttonRef} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={`${BUTTON_BASE} ${POSITION[variant] || POSITION.staff}`}>
      <span aria-hidden="true" className="text-base leading-none">✦</span>
      Trợ lý
    </button>
  );

  return (
    <>
      {variant === 'customer' ? <Portal>{button}</Portal> : button}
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

import React, { useEffect, useId, useRef } from 'react';
import Portal from '../pages/Booking/components/Portal';
import { FOCUSABLE, trapTarget } from '../pages/Booking/components/focusTrap';

// Khoá cuộn nền khi có hộp thoại mở. Đếm số hộp đang mở để hộp lồng nhau không mở khoá sớm.
// Khung quản trị cuộn trong `main.content-scroll`, phía khách cuộn cả trang: khoá cả hai.
let scrollLocks = 0;
let savedOverflow = [];
function lockScroll() {
  if (scrollLocks++ > 0) return;
  const targets = [document.body, ...document.querySelectorAll('main.content-scroll')];
  savedOverflow = targets.map((el) => [el, el.style.overflow]);
  targets.forEach((el) => { el.style.overflow = 'hidden'; });
}
function unlockScroll() {
  if (--scrollLocks > 0) return;
  savedOverflow.forEach(([el, value]) => { el.style.overflow = value; });
  savedOverflow = [];
}

/** Hộp thoại trên cùng (portal gắn vào cuối body theo thứ tự mở): chỉ nó được nhận Esc / Tab. */
const isTopmost = (el) => {
  const all = document.querySelectorAll('[aria-modal="true"]');
  return all.length > 0 && all[all.length - 1] === el;
};

/**
 * Hộp thoại dùng chung phía quản trị (kế hoạch 79 đợt 2, báo cáo 78).
 *
 * Giữ nguyên props cũ (`isOpen`, `onClose`, `title`, `children`) để 9 trang đang dùng không phải sửa; thêm:
 *  · dựng ra `document.body` (không bị header/thẻ sân vẽ đè, lớp phủ che kín màn hình);
 *  · `role="dialog"` + `aria-modal` + `aria-labelledby` tiêu đề;
 *  · Esc đóng, Tab không chạy ra trang phía sau, đóng thì trả tiêu điểm về nút đã mở hộp;
 *  · khoá cuộn nền;
 *  · `busy`: đang gửi dữ liệu thì Esc / ✕ / bấm nền không đóng, để không bỏ dở thao tác.
 * Bấm ra nền KHÔNG đóng hộp (dễ mất dữ liệu đang gõ trong form), chỉ Esc và nút ✕.
 */
export function Modal({ isOpen, onClose, title, children, busy = false, size = 'lg' }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  // Các trang truyền `onClose` dạng hàm viết tại chỗ (đổi mỗi lần vẽ): giữ trong ref để effect
  // không chạy lại khi gõ phím, nếu không tiêu điểm sẽ bị kéo về đầu hộp sau mỗi chữ.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    const box = dialogRef.current;
    // Tiêu điểm đầu tiên: ô nhập đầu tiên nếu có (form), không thì nút ✕.
    const firstField = box?.querySelector('input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])');
    (firstField || box?.querySelector('[data-modal-close]'))?.focus({ preventScroll: true });
    lockScroll();

    const onKey = (event) => {
      if (!dialogRef.current || !isTopmost(dialogRef.current)) return;
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          closeRef.current?.();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      const target = trapTarget(items, document.activeElement, event.shiftKey);
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
      if (opener && typeof opener.focus === 'function' && opener.isConnected && !opener.disabled) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;
  const width = size === 'xl' ? 'max-w-2xl' : 'max-w-lg';

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-200/60 p-4 backdrop-blur-sm dark:bg-slate-950/80">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={`my-auto w-full ${width} max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 dark:border-slate-800 dark:bg-slate-900`}
        >
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 id={titleId} className="text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <button
              type="button"
              data-modal-close
              onClick={() => { if (!busy) onClose?.(); }}
              disabled={busy}
              aria-label="Đóng"
              title="Đóng (Esc)"
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="space-y-4">{children}</div>
        </div>
      </div>
    </Portal>
  );
}

// Bộ thành phần chung của khu quản trị (kế hoạch 80 đợt 5, hướng a): mọi nút chính cùng màu, cùng cỡ (≥ 44 px), mọi đầu trang
// cùng kiểu. Trước đây mỗi trang tự viết lớp nút riêng (rounded-2xl/3xl, py-2.5/3, font-semibold/bold).
export const BUTTON_CLASS = {
  primary:
    'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
  danger:
    'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300',
};

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }) {
  return <button type={type} className={`${BUTTON_CLASS[variant] || BUTTON_CLASS.primary} ${className}`.trim()} {...rest} />;
}

/** Đầu trang quản trị: một <h1>, một dòng mô tả, hành động bên phải; `children` (cảnh báo nhỏ) nằm dưới mô tả. */
export function PageHeader({ title, description, actions, children }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Badge({ children, variant = 'slate' }) {
  const styles = {
    emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
    rose: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
    sky: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
    violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
    slate: 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-700/50 dark:text-slate-300 dark:border-slate-600/30',
  };

  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${styles[variant] || styles.slate}`}>
      {children}
    </span>
  );
}

export function StatBox({ label, value, subtext, highlight }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6 shadow-xl shadow-slate-200/40 dark:shadow-slate-950/20">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      {subtext && <p className={`mt-2 text-xs ${highlight ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>{subtext}</p>}
    </div>
  );
}

/**
 * Thanh phân trang dùng chung — chỉ hiện khi thật sự có nhiều hơn 1 trang.
 * `meta` là shape trả về từ `getPagingData` ở backend: { page, limit, total, totalPages }.
 */
export function Pagination({ meta, onPageChange, itemLabel = 'mục' }) {
  if (!meta || meta.totalPages <= 1) return null;
  const { page, totalPages, total } = meta;

  return (
    <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-slate-500">{total != null ? `${total} ${itemLabel}` : ''}</span>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 px-4 py-2 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition"
        >
          ← Trước
        </button>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">Trang {page} / {totalPages}</span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 px-4 py-2 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition"
        >
          Sau →
        </button>
      </div>
    </div>
  );
}

export function Table({ headers, children }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90">
      <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
        <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50 uppercase tracking-wider text-xs text-slate-500 dark:text-slate-400">
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="px-6 py-4 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">{children}</tbody>
      </table>
    </div>
  );
}

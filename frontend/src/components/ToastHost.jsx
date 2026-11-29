import React, { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { getToasts, subscribe, dismissToast, TOAST_MS } from '../utils/toast';

const PALETTES = {
  error: 'border-rose-600/40 bg-rose-50 text-rose-900 dark:border-rose-400/40 dark:bg-rose-950 dark:text-rose-200',
  warning: 'border-amber-600/40 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-950 dark:text-amber-100',
  success: 'border-emerald-600/40 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-200'
};

function ToastItem({ toast }) {
  useEffect(() => {
    const timer = setTimeout(() => dismissToast(toast.id), TOAST_MS[toast.tone] || 6000);
    return () => clearTimeout(timer);
  }, [toast.id, toast.tone]);
  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border p-3 text-sm font-semibold shadow-lg ${PALETTES[toast.tone] || PALETTES.error}`}
    >
      <span className="min-w-0 break-words">{toast.message}</span>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label="Đóng thông báo"
        className="shrink-0 rounded-md px-1.5 text-base leading-none opacity-70 hover:opacity-100"
      >
        ✕
      </button>
    </div>
  );
}

/** Mount một lần ở App: vẽ các toast ở góc trên bên phải, trên cả modal (z-[1000]). */
export default function ToastHost() {
  const toasts = useSyncExternalStore(subscribe, getToasts, getToasts);
  if (!toasts.length || typeof document === 'undefined') return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[1000] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-96">
      {toasts.map((t) => <ToastItem key={t.id} toast={t} />)}
    </div>,
    document.body
  );
}

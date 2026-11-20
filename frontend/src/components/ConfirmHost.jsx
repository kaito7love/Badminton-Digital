import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Portal from '../pages/Booking/components/Portal';
import { FOCUSABLE, trapTarget } from '../pages/Booking/components/focusTrap';
import { getCurrentDialog, subscribe, settleDialog, normalizePrompt } from '../utils/confirmDialog';

/**
 * Mount một lần ở App: vẽ hộp xác nhận / nhập liệu của `utils/confirmDialog`.
 * Nằm trên cả modal của trang (z-[1100] > toast z-[1000]); mở thì tiêu điểm vào hộp và Tab bị khoá trong hộp,
 * Escape / bấm ra ngoài = huỷ, đóng thì trả tiêu điểm về nút đã mở hộp.
 */
export default function ConfirmHost() {
  const dialog = useSyncExternalStore(subscribe, getCurrentDialog, getCurrentDialog);
  if (!dialog) return null;
  // `key` buộc dựng lại khi hộp sau thay hộp trước (ô nhập về đúng giá trị mặc định).
  return <DialogView key={dialog.id} dialog={dialog} />;
}

function DialogView({ dialog }) {
  const { kind, title, message, confirmText, cancelText, danger, defaultValue, maxLength } = dialog;
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const cancelRef = useRef(null);
  const [value, setValue] = useState(defaultValue || '');
  const cancel = () => settleDialog(kind === 'confirm' ? false : null);
  const accept = () => settleDialog(kind === 'confirm' ? true : normalizePrompt(value));

  useEffect(() => {
    const opener = document.activeElement;
    // Hộp phá huỷ: tiêu điểm vào "Huỷ" để Enter lỡ tay không xoá; ô nhập: vào ô và chọn sẵn chữ.
    if (kind === 'prompt') { inputRef.current?.focus(); inputRef.current?.select(); } else cancelRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); cancel(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      const target = trapTarget(items, document.activeElement, event.shiftKey);
      if (target) { event.preventDefault(); target.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener && typeof opener.focus === 'function' && opener.isConnected && !opener.disabled) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/60 p-4 sm:items-center"
        onMouseDown={(event) => { if (event.target === event.currentTarget) cancel(); }}
      >
        <div
          ref={dialogRef}
          role={kind === 'confirm' && danger ? 'alertdialog' : 'dialog'}
          aria-modal="true"
          aria-labelledby="confirm-host-title"
          aria-describedby={message ? 'confirm-host-message' : undefined}
          className="max-h-full w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/15 dark:bg-slate-900"
        >
          <h2 id="confirm-host-title" className="font-kinetic text-xl font-black uppercase text-slate-900 dark:text-white">{title}</h2>
          {message && (
            <p id="confirm-host-message" className="mt-3 whitespace-pre-line break-words text-sm text-slate-700 dark:text-slate-300">{message}</p>
          )}
          {kind === 'prompt' && (
            <input
              ref={inputRef}
              value={value}
              maxLength={maxLength}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); accept(); } }}
              aria-label={title}
              className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button ref={cancelRef} type="button" onClick={cancel} className="btn-nike-dark text-xs">{cancelText}</button>
            <button
              type="button"
              onClick={accept}
              className={danger
                ? 'rounded-full border border-rose-600/50 bg-rose-600 px-6 py-3 font-kinetic text-xs font-black uppercase tracking-widest text-white hover:bg-rose-700'
                : 'btn-nike-bolt text-xs'}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}

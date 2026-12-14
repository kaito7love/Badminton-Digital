import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreIcon } from '../../../components/icons';
import { courtMenuItems } from '../courtCard';

/**
 * Nút "⋯" 44 px trên thẻ sân + menu nhỏ (kế hoạch 80 đợt 3). Mở bằng chuột / Enter / Space; mũi tên lên xuống đi giữa các mục;
 * Esc hoặc bấm ra ngoài thì đóng và trả focus về nút.
 */
export default function CourtActionsMenu({ court, onSelect }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const id = useId();
  const items = courtMenuItems(court.status);

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]')?.focus();
    const onDoc = (e) => {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('touchstart', onDoc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('touchstart', onDoc);
    };
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  const onMenuKey = (e) => {
    const nodes = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])];
    const at = nodes.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); nodes[(at + 1) % nodes.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); nodes[(at - 1 + nodes.length) % nodes.length]?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Tuỳ chọn ${court.name}`}
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <MoreIcon className="h-5 w-5" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id={id}
          role="menu"
          aria-label={`Tuỳ chọn ${court.name}`}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-12 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          {items.map((item) => (
            <React.Fragment key={item.key}>
              {item.separated && <div role="separator" className="my-1 border-t border-slate-200 dark:border-slate-700" />}
              <button
                type="button"
                role="menuitem"
                onClick={() => { close(false); onSelect(item.key); }}
                className={`flex min-h-[44px] w-full items-center rounded-xl px-3 text-left text-sm font-semibold transition focus:outline-none ${
                  item.danger
                    ? 'text-rose-700 hover:bg-rose-500/10 focus:bg-rose-500/10 dark:text-rose-400'
                    : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

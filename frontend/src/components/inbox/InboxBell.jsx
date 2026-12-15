import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { relativeTime } from '../site/notificationView';
import { badge, groupIcon, inboxLabel, safeLink } from './inboxView';

import { BellIcon } from '../icons';
const PANEL_WIDTH = 340;

/**
 * Chuông thông báo của nhân sự (kế hoạch 44, phần B). Thuần theo props — dữ liệu do `useInbox` lo.
 * Bảng thả xuống vẽ qua portal ở `document.body` với vị trí `fixed` tính từ nút chuông, vì chuông nằm trong thanh bên
 * (cuộn được, có thể thu gọn) nên một bảng `absolute` sẽ bị cắt.
 */
export default function InboxBell({ unreadCount = 0, items = [], onMarkAllRead, onNavigate, now }) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState(null);
  const buttonRef = useRef(null);
  const text = badge(unreadCount);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggle = () => {
    if (!open && buttonRef.current) setRect(buttonRef.current.getBoundingClientRect());
    setOpen((o) => !o);
  };
  const close = () => setOpen(false);

  // Chuông ở nửa trên màn hình (thanh tiêu đề desktop) thì bảng mở XUỐNG; ở nửa dưới (khối tài khoản trong thanh bên
  // hoặc bottom sheet điện thoại) thì mở LÊN. Luôn nằm trọn trong khung nhìn.
  const margin = 8;
  const below = rect ? rect.top < window.innerHeight / 2 : true;
  const left = rect ? Math.max(margin, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - margin)) : margin;
  const placement = rect
    ? (below
      ? { top: rect.bottom + margin, maxHeight: window.innerHeight - rect.bottom - margin * 2 }
      : { bottom: window.innerHeight - rect.top + margin, maxHeight: rect.top - margin * 2 })
    : { top: margin };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={inboxLabel(unreadCount)}
        onClick={toggle}
        className="relative rounded-xl border border-slate-200 bg-slate-100 p-2 text-base leading-none text-slate-600 transition hover:border-emerald-500/40 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
      >
        <BellIcon className="h-5 w-5" />
        {text && (
          <span data-testid="inbox-badge" className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
            {text}
          </span>
        )}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[900]" onClick={close}>
          <div
            id="inbox-panel"
            role="dialog"
            aria-label="Thông báo"
            onClick={(e) => e.stopPropagation()}
            style={{ left, width: Math.min(PANEL_WIDTH, window.innerWidth - margin * 2), ...placement }}
            className="fixed overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between px-2 pb-2 pt-1">
              <p className="text-sm font-black text-slate-900 dark:text-white">Thông báo</p>
              {unreadCount > 0 && (
                <button type="button" onClick={onMarkAllRead} className="text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400">Đánh dấu đã đọc hết</button>
              )}
            </div>
            {items.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-slate-500">Chưa có thông báo nào gần đây.</p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id}>
                    <Link
                      to={safeLink(n.link)}
                      onClick={() => { close(); onNavigate?.(); }}
                      className={`flex gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-100 dark:hover:bg-slate-800 ${n.unread ? 'bg-emerald-500/5' : ''}`}
                    >
                      <span aria-hidden="true" className="text-lg leading-6">{groupIcon(n.group)}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${n.unread ? 'font-black text-slate-900 dark:text-white' : 'font-semibold text-slate-700 dark:text-slate-300'}`}>{n.title}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{n.body}</span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">{relativeTime(n.createdAt, now)}</span>
                      </span>
                      {n.unread && <span aria-label="chưa đọc" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/inbox" onClick={() => { close(); onNavigate?.(); }} className="mt-1 block rounded-xl px-3 py-2 text-center text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              Xem tất cả →
            </Link>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

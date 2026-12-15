import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { inboxService } from '../../services/apiServices';
import { relativeTime } from '../../components/site/notificationView';
import { GROUPS, groupIcon, groupLabel, safeLink, INBOX_CHANGED_EVENT } from '../../components/inbox/inboxView';

import { Bone, SkeletonRegion } from '../../components/skeleton/Skeleton';
const PAGE_LIMIT = 50;

/** Trang thông báo của nhân sự (kế hoạch 44, phần B): mọi thông báo gần đây, lọc theo nhóm / chưa đọc. */
export default function InboxPage() {
  const [group, setGroup] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [state, setState] = useState({ items: [], unreadCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = { limit: PAGE_LIMIT };
      if (group) params.group = group;
      if (unreadOnly) params.unread = 'true';
      const res = await inboxService.list(params);
      const data = res.data?.data;
      setState({ items: data?.items || [], unreadCount: Number(data?.unreadCount) || 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Không tải được thông báo. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [group, unreadOnly]);

  useEffect(() => { setLoading(true); load(); }, [load]);
  useEffect(() => {
    window.addEventListener(INBOX_CHANGED_EVENT, load);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    return () => { window.removeEventListener(INBOX_CHANGED_EVENT, load); clearInterval(timer); };
  }, [load]);

  const markAllRead = async () => {
    try {
      await inboxService.markRead();
      window.dispatchEvent(new Event(INBOX_CHANGED_EVENT));
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Không đánh dấu được. Vui lòng thử lại.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Thông báo</h1>
          <p className="text-sm font-medium text-slate-500">Những việc cần chú ý trong 14 ngày gần đây theo vai trò của bạn.</p>
        </div>
        <button
          onClick={markAllRead}
          disabled={state.unreadCount === 0}
          className="rounded-2xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
        >
          Đánh dấu đã đọc hết{state.unreadCount > 0 ? ` (${state.unreadCount})` : ''}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {GROUPS.map((g) => (
          <button
            key={g.label}
            onClick={() => setGroup(g.value)}
            aria-pressed={group === g.value}
            className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${group === g.value ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'}`}
          >
            {g.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> Chỉ chưa đọc
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800/70 dark:bg-slate-900/50">
        {loading ? (
          <SkeletonRegion label="Đang tải thông báo…" className="divide-y divide-slate-100 dark:divide-slate-800/60">{[0, 1, 2, 3, 4].map((i) => (<div key={i} className="flex gap-3 px-4 py-4"><Bone className="h-9 w-9 shrink-0 rounded-xl" /><div className="flex-1 space-y-2"><Bone className="h-4 w-2/3" /><Bone className="h-3 w-1/3" /></div></div>))}</SkeletonRegion>
        ) : error ? (
          <p className="px-4 py-10 text-center text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
        ) : state.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">Không có thông báo nào{group ? ` thuộc nhóm "${groupLabel(group)}"` : ''}.</p>
        ) : (
          <ul>
            {state.items.map((n) => (
              <li key={n.id} className="border-t border-slate-100 first:border-t-0 dark:border-slate-800/50">
                <Link to={safeLink(n.link)} className={`flex gap-4 px-4 py-3.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/30 ${n.unread ? 'bg-emerald-500/5' : ''}`}>
                  <span aria-hidden="true" className="text-xl leading-7">{groupIcon(n.group)}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.unread ? 'font-black text-slate-900 dark:text-white' : 'font-semibold text-slate-700 dark:text-slate-300'}`}>{n.title}</span>
                    <span className="block text-sm text-slate-500 dark:text-slate-400">{n.body}</span>
                    <span className="mt-1 block text-xs text-slate-400">{groupLabel(n.group)} · {relativeTime(n.createdAt)}</span>
                  </span>
                  {n.unread && <span aria-label="chưa đọc" className="mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

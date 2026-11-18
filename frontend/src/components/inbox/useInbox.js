import { useCallback, useEffect, useRef, useState } from 'react';
import { inboxService } from '../../services/apiServices';
import { applyReadAll, INBOX_CHANGED_EVENT } from './inboxView';

const POLL_MS = 30 * 1000;
const PREVIEW_LIMIT = 8;

/**
 * Thông báo của nhân sự cho chuông ở thanh bên (kế hoạch 44, phần B): hỏi lại mỗi 30 giây khi tab đang hiện, khi tab
 * quay lại foreground, sau mỗi lần điều hướng (`routeKey`) và khi trang /inbox phát `INBOX_CHANGED_EVENT`.
 * `enabled = false` thì không gọi API nào.
 */
export default function useInbox({ enabled, routeKey }) {
  const [state, setState] = useState({ items: [], unreadCount: 0 });
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await inboxService.list({ limit: PREVIEW_LIMIT });
      const data = res.data?.data;
      if (alive.current && data) setState({ items: data.items || [], unreadCount: Number(data.unreadCount) || 0 });
    } catch {
      // Chuông chỉ là tiện ích: lỗi mạng/401 thì giữ số cũ, lần sau thử lại. Phiên hết hạn do apiClient xử lý.
    }
  }, [enabled]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ items: [], unreadCount: 0 });
      return undefined;
    }
    refresh();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(INBOX_CHANGED_EVENT, refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(INBOX_CHANGED_EVENT, refresh);
    };
  }, [enabled, refresh, routeKey]);

  const markAllRead = useCallback(async () => {
    setState((s) => applyReadAll(s));
    try {
      await inboxService.markRead();
    } catch {
      // lỗi thì lấy lại số thật từ server
    }
    window.dispatchEvent(new Event(INBOX_CHANGED_EVENT));
  }, []);

  return { ...state, refresh, markAllRead };
}

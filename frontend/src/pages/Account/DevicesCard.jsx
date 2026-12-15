import React, { useCallback, useEffect, useState } from 'react';
import { authService } from '../../services/apiServices';
import { serverMessage } from '../../utils/serverMessage';
import InlineNotice from '../../components/InlineNotice';
import { lastSeenText, orderSessions, otherSessionsCount } from './devicesView';

import { SkeletonRegion, SkeletonList } from '../../components/skeleton/Skeleton';
/**
 * Thiết bị đang đăng nhập bằng tài khoản này (kế hoạch 55, M1): khách tự nhận ra thiết bị lạ và đăng xuất nó.
 * Server chỉ trả phiên của chính khách; IP đã che bớt.
 * `refreshKey` đổi (vd. sau khi đổi mật khẩu ở thẻ bên cạnh) thì tải lại danh sách.
 */
export default function DevicesCard({ refreshKey = 0 }) {
  const [sessions, setSessions] = useState(null);
  const [busy, setBusy] = useState(null); // id đang đăng xuất, hoặc 'others'
  const [status, setStatus] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await authService.listSessions();
      setSessions(res.data?.data || []);
    } catch (err) {
      setStatus({ type: 'error', message: serverMessage(err, 'Không tải được danh sách thiết bị.') });
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const revoke = async (session) => {
    setBusy(session.id);
    setStatus(null);
    try {
      await authService.revokeSession(session.id);
      setStatus({ type: 'success', message: `Đã đăng xuất ${session.device}.` });
      await load();
    } catch (err) {
      setStatus({ type: 'error', message: serverMessage(err, 'Không đăng xuất được thiết bị này.') });
    } finally {
      setBusy(null);
    }
  };

  const revokeOthers = async () => {
    setBusy('others');
    setStatus(null);
    try {
      const res = await authService.revokeOtherSessions();
      setStatus({ type: 'success', message: `Đã đăng xuất ${res.data?.data?.revoked ?? 0} thiết bị khác.` });
      await load();
    } catch (err) {
      setStatus({ type: 'error', message: serverMessage(err, 'Không đăng xuất được các thiết bị khác.') });
    } finally {
      setBusy(null);
    }
  };

  const list = orderSessions(sessions);
  const others = otherSessionsCount(sessions);

  return (
    <section className="nike-card-static p-7" aria-labelledby="devices-title">
      <h2 id="devices-title" className="font-kinetic text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
        Thiết bị đăng nhập
      </h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Những thiết bị đang đăng nhập bằng tài khoản của bạn. Thấy thiết bị lạ thì đăng xuất nó, rồi đổi mật khẩu.
      </p>

      <InlineNotice className="mt-4" tone={status?.type} message={status?.message} onClose={() => setStatus(null)} />

      {sessions === null && !status && <SkeletonRegion label="Đang tải danh sách thiết bị…" className="mt-5"><SkeletonList rows={2} /></SkeletonRegion>}

      {sessions !== null && (
        <ul className="mt-5 divide-y divide-slate-100 dark:divide-white/5" data-testid="device-list">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={s.current ? 'device-current' : 'device-other'} data-session-id={s.id}>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {s.device}
                  {s.current && (
                    <span className="ml-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-kinetic text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                      Thiết bị này
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {s.ip ? `IP ${s.ip} · ` : ''}Dùng lần cuối: {lastSeenText(s.lastUsedAt)}
                </p>
              </div>
              {!s.current && (
                <button
                  type="button"
                  onClick={() => revoke(s)}
                  disabled={busy !== null}
                  aria-label={`Đăng xuất ${s.device}`}
                  className="btn-nike-dark text-xs disabled:opacity-60"
                >
                  {busy === s.id ? 'Đang đăng xuất…' : 'Đăng xuất'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {others > 0 && (
        <button type="button" onClick={revokeOthers} disabled={busy !== null} className="btn-nike-bolt mt-5 text-xs disabled:opacity-60">
          {busy === 'others' ? 'Đang đăng xuất…' : `Đăng xuất ${others} thiết bị khác`}
        </button>
      )}
    </section>
  );
}

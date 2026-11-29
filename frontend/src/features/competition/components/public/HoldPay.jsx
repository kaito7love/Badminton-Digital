import React, { useEffect, useRef, useState } from 'react';
import { Dialog } from '../Dialog';
import { Button, Notice, Spinner } from '../ui';
import { feesApi } from '../../api/feesApi';
import { toCompetitionError } from '../../lib/errors';
import { countdownText, holdRemainingMs, pendingFeeFor, safePaymentUrl } from '../../lib/holdPay';
import { formatVnd } from '../../lib/publicHub';

// Giữ chỗ chờ thanh toán (kế hoạch 59, D3): số tiền, đếm ngược tới hạn giữ chỗ và nút sang VNPay.
// `HoldPayCard` hiển thị một khoản đã biết (`fee` = { id, amount, seats, expiresAt, paymentUrl? }); `MyHoldPanel` tự tìm khoản đang chờ trả của mình
// cho một giải / buổi (khi khách tải lại trang, hoặc quay về từ cổng mà chưa trả).

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function HoldPayCard({ fee, onExpired, onCancel, busy = false, compact = false }) {
  const now = useNow();
  const left = holdRemainingMs(fee.expiresAt, now);
  const expired = left <= 0;
  const [state, setState] = useState({ busy: false, error: null });
  const notified = useRef(false);

  useEffect(() => {
    if (expired && !notified.current) { notified.current = true; if (onExpired) onExpired(); }
  }, [expired, onExpired]);

  const pay = async () => {
    setState({ busy: true, error: null });
    try {
      let url = safePaymentUrl(fee.paymentUrl);
      if (!url) url = safePaymentUrl((await feesApi.payUrl(fee.id)).paymentUrl);
      if (!url) throw new Error('Chưa lấy được liên kết thanh toán. Thử lại sau ít giây.');
      window.location.assign(url);
    } catch (err) {
      setState({ busy: false, error: toCompetitionError(err) });
    }
  };

  const people = fee.seats > 1 ? ` (${fee.seats} người)` : '';
  return (
    <div className={`space-y-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 ${compact ? 'p-3' : 'p-4'}`} data-testid="hold-pay">
      <p className="text-sm font-bold text-amber-900 dark:text-amber-100">
        {expired ? 'Giữ chỗ đã hết hạn.' : <>Chỗ của bạn đang được giữ — còn <span className="tabular-nums" data-testid="hold-countdown">{countdownText(left)}</span></>}
      </p>
      <p className="text-sm text-slate-700 dark:text-slate-200">Lệ phí cần thanh toán: <b data-testid="hold-amount">{formatVnd(fee.amount)}</b>{people}</p>
      {expired ? (
        <p className="text-xs text-slate-600 dark:text-slate-300">Chỗ đã được nhả cho người khác. Nếu giải còn chỗ bạn có thể đăng ký lại.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button busy={state.busy} onClick={pay}>Thanh toán qua VNPay</Button>
            {onCancel && <Button variant="secondary" busy={busy} onClick={onCancel}>Bỏ giữ chỗ</Button>}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">Thanh toán xong, hệ thống tự xác nhận đăng ký. Không trả kịp thì chỗ sẽ được nhả và bạn không bị trừ tiền.</p>
        </>
      )}
      {state.error && <Notice error={state.error} />}
    </div>
  );
}

export function MyHoldPanel({ kind, targetId, hold, onExpired, onCancel, busy }) {
  const [state, setState] = useState({ loading: true, fee: null, error: null });
  const load = () => {
    setState({ loading: true, fee: null, error: null });
    feesApi.mine({ kind, targetId })
      .then((fees) => setState({ loading: false, fee: pendingFeeFor(fees, kind, targetId), error: null }))
      .catch((err) => setState({ loading: false, fee: null, error: toCompetitionError(err) }));
  };
  useEffect(load, [kind, targetId, hold && hold.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state.loading) return <Spinner label="Đang kiểm tra khoản lệ phí…" />;
  if (state.error) return <Notice error={state.error} onRetry={load} />;
  if (!state.fee) return null;
  return <HoldPayCard fee={state.fee} onExpired={onExpired} onCancel={onCancel} busy={busy} />;
}

/** Hộp thoại thanh toán ngay sau khi đăng ký (có `payment` trong phản hồi). */
export function HoldPayDialog({ title, payment, onClose, onExpired }) {
  return (
    <Dialog title={title} onClose={onClose} actions={[{ label: 'Để sau', onClick: onClose }]}>
      <HoldPayCard fee={payment} onExpired={onExpired} />
    </Dialog>
  );
}

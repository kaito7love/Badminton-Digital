import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext';
import { Badge } from '../../../../components/UIComponents';
import { feesApi } from '../../api/feesApi';
import { useAction } from '../../hooks/useAction';
import { useCompetition } from '../../context/CompetitionContext';
import { permissionsFor } from '../../lib/permissions';
import { fmtDateTime } from '../../lib/format';
import { feeStatusInfo } from '../../lib/holdPay';
import { formatVnd, hubPaths } from '../../lib/publicHub';
import { Button, Card, EmptyState, Notice, PageHeader, Spinner } from '../../components/ui';
import { promptDialog } from '../../../../utils/confirmDialog';

// Đối soát lệ phí thi đấu online (kế hoạch 59, D3). Khoản "đã nhận tiền nhưng chưa giữ được chỗ" (paid_unconfirmed) cần quầy HOÀN TIỀN THỦ CÔNG
// cho khách rồi đánh dấu đã xử lý ở đây. Nhân viên chỉ xem; quản lý / admin mới đóng được khoản. Hoàn tiền qua cổng chưa có.

const FILTERS = [
  ['paid_unconfirmed', 'Cần hoàn tiền'],
  ['pending', 'Đang chờ trả'],
  ['paid', 'Đã trả, chờ xác nhận chỗ'],
  ['confirmed', 'Đã đăng ký'],
  ['expired', 'Hết hạn'],
  ['cancelled', 'Đã đóng / huỷ']
];

const REASON = {
  HOLD_NO_SEAT: 'Hết chỗ khi tiền về (giữ chỗ đã hết hạn)',
  HOLD_RELEASED: 'Giữ chỗ đã bị nhả trước khi tiền về',
  INVALID_STATE: 'Giải / buổi không còn nhận đăng ký',
  ALREADY_REGISTERED: 'Người này đã được đăng ký (ví dụ nhân viên đăng ký hộ)',
  NOT_FOUND: 'Giải / buổi không còn tồn tại',
  NOT_ELIGIBLE: 'Không còn đủ điều kiện tham gia',
  NEEDS_ASSESSMENT: 'Chưa có điểm trình'
};

export default function FeesPage() {
  const { user } = useAuth();
  const perms = permissionsFor(user);
  const { toast } = useCompetition();
  const [status, setStatus] = useState('paid_unconfirmed');
  const [state, setState] = useState({ loading: true, items: [], error: null });
  const [run, { busy, error }] = useAction();

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    feesApi.reconciliation(status)
      .then((items) => setState({ loading: false, items, error: null }))
      .catch((err) => setState({ loading: false, items: [], error: err }));
  }, [status]);
  useEffect(load, [load]);

  const resolve = async (fee) => {
    const note = await promptDialog({
      title: 'Đã hoàn tiền cho khách?',
      message: `Xác nhận bạn đã hoàn ${formatVnd(fee.amount)} cho ${fee.customerName || 'khách'} (hoá đơn ${fee.invoiceNo || '—'}). Ghi chú cách hoàn (tuỳ chọn):`,
      confirmText: 'Đã hoàn tiền',
      maxLength: 255
    });
    if (note === null) return;
    const res = await run(() => feesApi.resolveRefunded(fee.id, note));
    if (res) { toast('Đã đóng khoản đối soát'); load(); }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <PageHeader title="Lệ phí thi đấu online" subtitle="Đối soát khoản khách đã trả qua VNPay mà chưa giữ được chỗ." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Trạng thái khoản lệ phí">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={status === key}
            onClick={() => setStatus(key)}
            className={`rounded-full border px-3 py-1.5 text-sm font-bold transition ${status === key ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {state.loading && <Spinner label="Đang tải…" />}
      {state.error && <Notice error={state.error} onRetry={load} />}
      {error && <Notice error={error} />}
      {!state.loading && !state.error && state.items.length === 0 && (
        <EmptyState title="Không có khoản nào">{status === 'paid_unconfirmed' ? 'Không có khoản nào cần hoàn tiền.' : 'Chưa có khoản nào ở trạng thái này.'}</EmptyState>
      )}

      <div className="space-y-3">
        {state.items.map((fee) => {
          const info = feeStatusInfo(fee.status);
          const link = fee.kind === 'session' ? hubPaths.session(fee.targetId) : hubPaths.tournament(fee.targetId);
          return (
            <Card key={fee.id}>
              <div className="flex flex-wrap items-start justify-between gap-3" data-testid="fee-row">
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {fee.customerName || `Khách #${fee.customerId}`}
                    {fee.customerPhone && <span className="ml-2 text-sm font-semibold text-slate-500">{fee.customerPhone}</span>}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    <Link to={link} className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">{fee.targetName}</Link>
                    {' · '}{fee.kind === 'session' ? 'Buổi giao lưu' : 'Giải'}{fee.seats > 1 ? ` · ${fee.seats} người` : ''}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Hoá đơn {fee.invoiceNo || '—'}{fee.paidAt ? ` · trả lúc ${fmtDateTime(fee.paidAt)}` : ''}
                  </p>
                  {fee.lastError && <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">Lý do: {REASON[fee.lastError] || fee.lastError}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <p className="text-lg font-black tabular-nums text-slate-900 dark:text-white">{formatVnd(fee.amount)}</p>
                  <Badge variant={info.tone}>{info.text.split(' — ')[0]}</Badge>
                  {fee.status === 'paid_unconfirmed' && perms.isManager && <Button busy={busy} onClick={() => resolve(fee)}>Đã hoàn tiền</Button>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {status === 'paid_unconfirmed' && !perms.isManager && state.items.length > 0 && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Chỉ quản lý chi nhánh hoặc admin mới đánh dấu đã hoàn tiền; nhân viên chuyển danh sách này cho quản lý.</p>
      )}
    </div>
  );
}

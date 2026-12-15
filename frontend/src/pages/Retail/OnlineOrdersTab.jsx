import React, { useCallback, useEffect, useRef, useState } from 'react';
import { salesOrderService } from '../../services/apiServices';
import { useBranch } from '../../contexts/BranchContext';
import { formatDateTime, formatTime } from '../../utils/datetime';
import { toast } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirmDialog';
import { formatMoney } from '../../utils/displayLabels';
import { SkeletonRegion, SkeletonList } from '../../components/skeleton/Skeleton';
import {
  CANCEL_REASON_MAX, canCancel, canCollectCash, checkCancelReason, isGatewayOrder, orderAmounts, orderSummary, paymentLabel, sortForCounter,
  variantLabel
} from './onlineOrdersView';

/**
 * Đơn khách đặt online đang chờ ở quầy (kế hoạch 71 · E3). Thông báo "Đơn hàng online mới" dẫn tới đây.
 *  - Đơn tiền mặt: "Khách đã nhận – thu tiền" → checkout cash, ra hoá đơn.
 *  - Đơn chuyển khoản / VNPay: chỉ xem hạn; tiền chỉ được ghi nhận qua webhook/IPN, quầy không thu tay.
 *  - Huỷ: bắt buộc lý do (vào nhật ký, không gửi khách); hàng trả về kho, khách có tài khoản được báo.
 */
const REFRESH_MS = 30000;

const errorMessageOf = (err, fallback) =>
  err?.response?.data?.errors?.[0]?.message || err?.response?.data?.message || fallback;

function CancelForm({ order, busy, onSubmit, onClose }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const inputId = `cancel-reason-${order.id}`;
  const submit = (e) => {
    e.preventDefault();
    const checked = checkCancelReason(value);
    if (checked.error) { setError(checked.error); return; }
    onSubmit(checked.reason);
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-2 rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/20 p-4">
      <label htmlFor={inputId} className="block text-xs font-bold text-rose-700 dark:text-rose-300">
        Lý do huỷ (bắt buộc — chỉ lưu trong nhật ký, khách không thấy)
      </label>
      <textarea
        id={inputId}
        rows={2}
        maxLength={CANCEL_REASON_MAX}
        value={value}
        onChange={(e) => { setValue(e.target.value); setError(null); }}
        placeholder="Ví dụ: khách gọi báo không lấy nữa"
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        autoFocus
      />
      {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
        >
          {busy ? 'Đang huỷ…' : 'Xác nhận huỷ đơn'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Thôi
        </button>
      </div>
    </form>
  );
}

export function OrderCard({ order, timezone, busy, cancelling, onCollect, onStartCancel, onCancel, onCloseCancel }) {
  const { subtotal, voucher, total } = orderAmounts(order);
  const gateway = isGatewayOrder(order);
  return (
    <article
      aria-label={`Đơn #${order.id}`}
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/80"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Đơn #{order.id}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Đặt lúc {formatDateTime(order.createdAt, timezone)}</p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-bold ${
            gateway
              ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          }`}
        >
          {paymentLabel(order)}
        </span>
      </header>

      <dl className="mt-3 grid gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-slate-500 dark:text-slate-400">Khách:</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {order.contactName || order.customer?.fullName || '—'}
            {(order.contactPhone || order.customer?.phone) && ` · ${order.contactPhone || order.customer?.phone}`}
          </dd>
        </div>
        {order.customerNote && (
          <div className="flex gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Ghi chú:</dt>
            <dd className="text-slate-700 dark:text-slate-300">{order.customerNote}</dd>
          </div>
        )}
      </dl>

      <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
        {(order.lines || []).map((line) => (
          <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-slate-800 dark:text-slate-200">
              {line.variant?.product?.name || `Sản phẩm #${line.variantId}`}
              {variantLabel(line.variant) ? <span className="text-slate-500 dark:text-slate-400"> · {variantLabel(line.variant)}</span> : null}
              <span className="text-slate-500 dark:text-slate-400"> x{line.quantity}</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{formatMoney(line.lineTotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-3 space-y-0.5 text-right text-sm">
        {voucher > 0 && (
          <>
            <p className="text-slate-500 dark:text-slate-400">Tạm tính {formatMoney(subtotal)}</p>
            <p className="text-emerald-700 dark:text-emerald-300">Mã {order.voucherCode}: -{formatMoney(voucher)}</p>
          </>
        )}
        <p className="text-base font-black text-slate-900 dark:text-white">Tổng {formatMoney(total)}</p>
      </div>

      {gateway && (
        <p className="mt-3 rounded-xl border border-sky-500/30 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
          ⏳ Chờ khách thanh toán{order.paymentDeadlineAt ? ` (hạn ${formatTime(order.paymentDeadlineAt, timezone)})` : ''}. Tiền được ghi nhận tự động khi khách trả xong — quầy không thu tay đơn này.
        </p>
      )}

      {!cancelling && (
        <div className="mt-4 flex flex-wrap gap-2">
          {canCollectCash(order) && (
            <button
              type="button"
              onClick={() => onCollect(order)}
              disabled={busy}
              className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-black uppercase tracking-wide text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Đang thu…' : 'Khách đã nhận – thu tiền'}
            </button>
          )}
          {canCancel(order) && (
            <button
              type="button"
              onClick={() => onStartCancel(order)}
              disabled={busy}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
            >
              Huỷ đơn
            </button>
          )}
        </div>
      )}
      {cancelling && <CancelForm order={order} busy={busy} onSubmit={(reason) => onCancel(order, reason)} onClose={onCloseCancel} />}
    </article>
  );
}

export default function OnlineOrdersTab() {
  const { activeTimezone } = useBranch() || {};
  const [orders, setOrders] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const busyRef = useRef(false);
  busyRef.current = busyId !== null || cancellingId !== null;

  const load = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await salesOrderService.getAll({ channel: 'online', status: 'open', limit: 100 });
      setOrders(sortForCounter(res.data?.data || []));
      setLoadError(null);
    } catch (err) {
      // Lần làm mới ngầm lỗi thì giữ danh sách cũ, chỉ báo khi tải lần đầu / bấm "Làm mới".
      if (!silent) setLoadError(errorMessageOf(err, 'Không tải được đơn online.'));
    }
  }, []);

  useEffect(() => {
    load();
    // Đơn mới tới bất cứ lúc nào: hỏi lại mỗi 30 giây khi tab đang mở, và khi quay lại cửa sổ — nhưng không khi
    // nhân viên đang thu tiền / gõ lý do huỷ (danh sách đổi dưới tay là bấm nhầm đơn).
    const tick = () => { if (document.visibilityState === 'visible' && !busyRef.current) load({ silent: true }); };
    const id = window.setInterval(tick, REFRESH_MS);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(id); window.removeEventListener('focus', tick); };
  }, [load]);

  const collect = async (order) => {
    const { total } = orderAmounts(order);
    const ok = await confirmDialog({
      title: 'Thu tiền mặt',
      message: `${orderSummary(order)}\nThu ${formatMoney(total)} tiền mặt và giao hàng cho khách?`,
      confirmText: `Đã thu ${formatMoney(total)}`,
      cancelText: 'Chưa',
    });
    if (!ok) return;
    setBusyId(order.id);
    try {
      const res = await salesOrderService.checkout(order.id, { paymentMethod: 'cash' });
      toast.success(`Đã thu ${formatMoney(res.data?.data?.totalAmount ?? total)} — hoá đơn ${res.data?.data?.invoiceNo || ''}`.trim());
      await load();
    } catch (err) {
      toast.error(errorMessageOf(err, 'Không thu tiền được cho đơn này.'));
      await load({ silent: true });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (order, reason) => {
    setBusyId(order.id);
    try {
      await salesOrderService.cancel(order.id, reason);
      toast.success(`Đã huỷ đơn #${order.id}, hàng đã trả về kho.`);
      setCancellingId(null);
      await load();
    } catch (err) {
      toast.error(errorMessageOf(err, 'Không huỷ được đơn này.'));
      await load({ silent: true });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="online-orders-title" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="online-orders-title" className="text-xl font-bold text-slate-900 dark:text-slate-100">Đơn online chờ ở quầy</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Khách đặt trên web, tới quầy nhận hàng. Đơn đặt trước xếp trước; danh sách tự làm mới mỗi 30 giây.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          ↻ Làm mới
        </button>
      </div>

      {loadError && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
          {loadError}
        </p>
      )}
      {orders === null && !loadError && <SkeletonRegion label="Đang tải đơn online…"><SkeletonList rows={4} /></SkeletonRegion>}
      {orders?.length === 0 && (
        <p className="rounded-3xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Chưa có đơn online nào đang chờ.
        </p>
      )}
      {orders?.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              timezone={activeTimezone}
              busy={busyId === order.id}
              cancelling={cancellingId === order.id}
              onCollect={collect}
              onStartCancel={(o) => setCancellingId(o.id)}
              onCancel={cancel}
              onCloseCancel={() => setCancellingId(null)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

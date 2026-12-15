import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import { vnpayService } from '../../services/apiServices';
import { feesApi } from '../../features/competition/api/feesApi';
import { hubPaths } from '../../features/competition/lib/publicHub';
import { RETURN_POLL_INTERVAL_MS, queryToObject, returnState, shouldPollAgain } from './vnpayFlow';

import { AlertIcon, CheckCircleIcon, ClockIcon, InfoIcon } from '../../components/icons';
/**
 * Trang VNPay đưa khách quay về (`VNPAY_RETURN_URL`). Chỉ HIỂN THỊ: server xác minh chữ ký của tham số trên URL rồi trả
 * trạng thái thật từ DB; nếu cổng báo thành công mà tiền chưa được ghi nhận (IPN tới chậm) thì hỏi lại vài lần.
 */
export default function VnpayReturnPage() {
  const { search } = useLocation();
  const [state, setState] = useState({ kind: 'loading' });
  const [fee, setFee] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const query = queryToObject(search);

    const check = async (tries) => {
      let next;
      try {
        const res = await vnpayService.getReturn(query);
        next = returnState(res.data?.data);
      } catch {
        next = { kind: 'error' };
      }
      if (cancelled) return;
      setState(next);
      if (shouldPollAgain(next, tries + 1)) timer = setTimeout(() => check(tries + 1), RETURN_POLL_INTERVAL_MS);
    };

    if (!query.vnp_SecureHash) setState({ kind: 'invalid' });
    else check(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // Trả cho lệ phí thi đấu: lấy tên giải / buổi để dẫn khách về đúng trang.
  useEffect(() => {
    if (!state.feeId) return;
    feesApi.get(state.feeId).then(setFee).catch(() => setFee(null));
  }, [state.feeId]);

  const orderLink = state.orderId ? `/orders/${state.orderId}` : '/orders';
  const view = {
    loading: { icon: ClockIcon, title: 'Đang kiểm tra kết quả…', text: 'Vui lòng đợi trong giây lát.' },
    waiting: { icon: ClockIcon, title: 'Đang xác nhận thanh toán', text: 'VNPay báo giao dịch thành công, hệ thống đang ghi nhận tiền về. Trang này tự cập nhật.' },
    paid: { icon: CheckCircleIcon, title: 'Thanh toán thành công', text: 'Đơn hàng của bạn đã được thanh toán. Cảm ơn bạn!' },
    failed: { icon: AlertIcon, title: 'Thanh toán chưa thành công', text: `${state.message || ''} Đơn vẫn được giữ, bạn có thể thanh toán lại từ trang đơn hàng trước khi hết 30 phút.` },
    invalid: { icon: AlertIcon, title: 'Không xác minh được kết quả', text: 'Đường dẫn không hợp lệ hoặc không phải từ VNPay. Nếu bạn đã trả tiền, hãy xem trạng thái ở trang đơn hàng.' },
    unconfirmed: { icon: AlertIcon, title: 'Đã nhận tiền nhưng chưa giữ được chỗ', text: 'Giữ chỗ của bạn không còn (hết hạn và đã có người khác lấy chỗ). Hãy liên hệ quầy để được hoàn tiền — số tiền không bị mất.' },
    error: { icon: InfoIcon, title: 'Chưa kiểm tra được kết quả', text: 'Có lỗi kết nối. Bạn có thể xem trạng thái đơn ở trang đơn hàng.' }
  }[state.kind] || {};

  if (state.feeId) {
    view.text = {
      paid: `Bạn đã được đăng ký${fee ? `: ${fee.targetName}` : ''}. Cảm ơn bạn!`,
      waiting: 'Hệ thống đang ghi nhận thanh toán và xác nhận chỗ của bạn. Trang này tự cập nhật.',
      failed: `${state.message || ''} Chỗ của bạn vẫn được giữ đến hết hạn giữ chỗ — quay lại trang giải để thanh toán lại.`
    }[state.kind] || view.text;
  }
  const target = fee ? (fee.kind === 'session' ? hubPaths.session(fee.targetId) : hubPaths.tournament(fee.targetId)) : hubPaths.home;
  const link = state.feeId ? { to: target, label: fee ? 'Về trang giải / buổi' : 'Về trang thi đấu' } : { to: orderLink, label: state.orderId ? 'Xem đơn hàng' : 'Đơn mua của tôi' };

  return (
    <CustomerLayout
      eyebrow="VNPay"
      title={
        <>
          KẾT QUẢ <span className="text-gradient-nike">THANH TOÁN</span>
        </>
      }
    >
      <div className="nike-card-static mx-auto max-w-xl p-10 text-center" data-testid={`vnpay-return-${state.kind}`}>
        <view.icon className="mx-auto h-14 w-14 text-emerald-600 dark:text-emerald-400" />
        <p className="mt-4 font-kinetic text-xl font-black uppercase text-slate-900 dark:text-white">{view.title}</p>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{view.text}</p>
        {state.kind !== 'loading' && (
          <Link to={link.to} className="btn-nike-bolt mt-7 text-xs">
            {link.label}
          </Link>
        )}
      </div>
    </CustomerLayout>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import { vnpayService } from '../../services/apiServices';
import { RETURN_POLL_INTERVAL_MS, queryToObject, returnState, shouldPollAgain } from './vnpayFlow';

/**
 * Trang VNPay đưa khách quay về (`VNPAY_RETURN_URL`). Chỉ HIỂN THỊ: server xác minh chữ ký của tham số trên URL rồi trả
 * trạng thái thật từ DB; nếu cổng báo thành công mà tiền chưa được ghi nhận (IPN tới chậm) thì hỏi lại vài lần.
 */
export default function VnpayReturnPage() {
  const { search } = useLocation();
  const [state, setState] = useState({ kind: 'loading' });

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

  const orderLink = state.orderId ? `/orders/${state.orderId}` : '/orders';
  const view = {
    loading: { icon: '⏳', title: 'Đang kiểm tra kết quả…', text: 'Vui lòng đợi trong giây lát.' },
    waiting: { icon: '⏳', title: 'Đang xác nhận thanh toán', text: 'VNPay báo giao dịch thành công, hệ thống đang ghi nhận tiền về. Trang này tự cập nhật.' },
    paid: { icon: '✅', title: 'Thanh toán thành công', text: 'Đơn hàng của bạn đã được thanh toán. Cảm ơn bạn!' },
    failed: { icon: '⚠️', title: 'Thanh toán chưa thành công', text: `${state.message || ''} Đơn vẫn được giữ, bạn có thể thanh toán lại từ trang đơn hàng trước khi hết 30 phút.` },
    invalid: { icon: '🚫', title: 'Không xác minh được kết quả', text: 'Đường dẫn không hợp lệ hoặc không phải từ VNPay. Nếu bạn đã trả tiền, hãy xem trạng thái ở trang đơn hàng.' },
    error: { icon: '📡', title: 'Chưa kiểm tra được kết quả', text: 'Có lỗi kết nối. Bạn có thể xem trạng thái đơn ở trang đơn hàng.' }
  }[state.kind] || {};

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
        <p className="text-5xl">{view.icon}</p>
        <p className="mt-4 font-kinetic text-xl font-black uppercase text-slate-900 dark:text-white">{view.title}</p>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{view.text}</p>
        {state.kind !== 'loading' && (
          <Link to={orderLink} className="btn-nike-bolt mt-7 text-xs">
            {state.orderId ? 'Xem đơn hàng' : 'Đơn mua của tôi'}
          </Link>
        )}
      </div>
    </CustomerLayout>
  );
}

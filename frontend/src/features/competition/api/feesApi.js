import apiClient from '../../../services/apiClient';

// Lệ phí thi đấu online (kế hoạch 59) nằm ở app chính, KHÔNG qua cổng /competition: tiền chỉ do app chính giữ.
const data = (res) => res.data.data;

export const feesApi = {
  /** Các khoản của tôi, lọc theo giải / buổi (kind = 'tournament' | 'session'). */
  mine: (params) => apiClient.get('/competition-fees/mine', { params }).then(data),
  get: (id) => apiClient.get(`/competition-fees/${id}`).then(data),
  /** URL VNPay mới cho khoản đang chờ trả (đóng cổng giữa chừng thì lấy lại). */
  payUrl: (id) => apiClient.post(`/competition-fees/${id}/vnpay-url`).then(data),
  // Quầy
  reconciliation: (status = 'paid_unconfirmed') => apiClient.get('/competition-fees/reconciliation', { params: { status } }).then(data),
  resolveRefunded: (id, note) => apiClient.post(`/competition-fees/${id}/resolve-refunded`, note ? { note } : {}).then(data)
};

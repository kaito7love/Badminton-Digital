// Trạng thái tính năng thi đấu phía trình duyệt (kế hoạch 80 đợt 2). Trước đây lần hỏi `/competition/status` đầu tiên lỗi mạng
// thì app coi như "chưa bật": báo "Tính năng thi đấu chưa được bật — hệ thống chưa cấu hình" (sai nguyên nhân) và ẩn menu.
// Giờ tách ba trạng thái: đang hỏi (`loading`), không hỏi được (`unreachable`) và đã có câu trả lời của server (`known`).

export const INITIAL_STATUS = Object.freeze({
  enabled: false,
  available: false,
  paymentsEnabled: true,
  loading: true,
  unreachable: false,
  known: false,
});

// Server trả lời rõ ràng (bật hay tắt) — tin câu trả lời đó.
export const statusAfterSuccess = (prev, next) => ({
  ...prev,
  ...next,
  loading: false,
  unreachable: false,
  known: true,
});

// Không hỏi được (mất mạng, 5xx). Đã từng có câu trả lời → giữ nguyên (không tự tắt tính năng vì một lần rớt mạng);
// chưa từng có → "không kết nối được", không phải "chưa bật".
export const statusAfterFailure = (prev) => (prev.known ? { ...prev, loading: false } : { ...prev, loading: false, unreachable: true });

// Bấm "Thử lại" khi đang không kết nối được: hiện lại vòng chờ.
export const statusRetrying = (prev) => (prev.unreachable ? { ...prev, loading: true } : prev);

// Mục "Thi đấu" trên menu: ẩn chỉ khi server nói tắt; không kết nối được thì vẫn hiện (bấm vào sẽ thấy lỗi + "Thử lại").
export const showCompetitionMenu = (status) => Boolean(status.enabled || status.unreachable);

// Khung trang thi đấu nên vẽ gì.
export const gateView = (status) => {
  if (status.loading) return 'loading';
  if (status.enabled) return 'ready';
  if (status.unreachable) return 'unreachable';
  return 'disabled';
};

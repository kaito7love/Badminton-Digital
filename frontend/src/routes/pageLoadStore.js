// Bộ đếm "đang tải mã của một trang" (kế hoạch 66, lớp A) — thuần JS, không phụ thuộc React.
// Router bật `v7_startTransition` nên lúc tải chunk trang mới, trang CŨ vẫn đứng yên trên màn hình;
// bộ đếm này cho thanh tiến trình biết để báo "cú bấm đã nhận".

/** Ngưỡng trước khi hiện thanh tiến trình: mạng nhanh thì tải xong trước ngưỡng, không nhấp nháy gì. */
export const PROGRESS_DELAY_MS = 120;

export function createPageLoadStore() {
  let pending = 0;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  return {
    /** Theo dõi một lần tải; trả lại đúng promise đó (thành công hay lỗi đều trừ bộ đếm). */
    track(promise) {
      pending += 1;
      emit();
      const done = () => {
        pending = Math.max(0, pending - 1);
        emit();
      };
      return Promise.resolve(promise).then(
        (value) => { done(); return value; },
        (err) => { done(); throw err; },
      );
    },
    getPending: () => pending,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** Dùng chung cho cả app (một thanh tiến trình). */
export const pageLoadStore = createPageLoadStore();

// Hộp xác nhận / nhập liệu trong trang, thay cho `confirm()` và `prompt()` của trình duyệt (kế hoạch 55, M2).
// Kho thuần (không đụng DOM) để test được; `components/ConfirmHost.jsx` đăng ký vào đây và vẽ.
//
//   if (!(await confirmDialog({ message: 'Xoá sân này?', danger: true }))) return;
//   const name = await promptDialog({ title: 'Đổi tên', defaultValue: old });   // null = huỷ
//
// Nhiều hộp cùng lúc xếp hàng: hộp sau chỉ hiện khi hộp trước đã đóng, nên mỗi Promise luôn được giải quyết đúng một lần.

let queue = [];
let nextId = 1;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const getCurrentDialog = () => queue[0] || null;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function enqueue(spec) {
  return new Promise((resolve) => {
    queue = [...queue, { ...spec, id: nextId++, resolve }];
    emit();
  });
}

/** Đóng hộp đang hiện với kết quả `value` (true/false cho confirm, chuỗi/null cho prompt). */
export function settleDialog(value) {
  const current = queue[0];
  if (!current) return;
  queue = queue.slice(1);
  current.resolve(value);
  emit();
}

/** @returns {Promise<boolean>} true = đồng ý. Escape, bấm ra ngoài và "Huỷ" đều là false. */
export function confirmDialog({ title = 'Xác nhận', message = '', confirmText = 'Đồng ý', cancelText = 'Huỷ', danger = false } = {}) {
  return enqueue({ kind: 'confirm', title, message, confirmText, cancelText, danger });
}

/** @returns {Promise<string|null>} chuỗi đã cắt khoảng trắng; null nếu huỷ hoặc để trống. */
export function promptDialog({ title = 'Nhập thông tin', message = '', defaultValue = '', confirmText = 'Lưu', cancelText = 'Huỷ', maxLength = 100 } = {}) {
  return enqueue({ kind: 'prompt', title, message, defaultValue, confirmText, cancelText, maxLength });
}

/** Chỉ cho test: bỏ hết hộp đang chờ (giải quyết bằng "huỷ"). */
export function resetDialogs() {
  const pending = queue;
  queue = [];
  pending.forEach((item) => item.resolve(item.kind === 'confirm' ? false : null));
  emit();
}

/** Giá trị trả về của prompt từ ô nhập: cắt khoảng trắng, rỗng → null. */
export const normalizePrompt = (value) => {
  const text = String(value ?? '').trim();
  return text || null;
};

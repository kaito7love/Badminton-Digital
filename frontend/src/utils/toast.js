// Thông báo nổi không chặn thao tác, thay cho `alert()` của trình duyệt (kế hoạch 50, B1).
// Kho thuần (không đụng DOM) để test được; `components/ToastHost.jsx` đăng ký vào đây và vẽ.
// Khác `InlineNotice` (gắn trong một trang): toast hiện đè lên mọi thứ kể cả hộp thoại đang mở, nên dùng cho
// lỗi/ghi chú phát sinh từ nút bấm trong modal.

export const MAX_TOASTS = 4;
export const TOAST_MS = { error: 8000, warning: 6000, success: 4000 };

let items = [];
let nextId = 1;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const getToasts = () => items;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function dismissToast(id) {
  const before = items.length;
  items = items.filter((t) => t.id !== id);
  if (items.length !== before) emit();
}

export function clearToasts() { items = []; emit(); }

function push(tone, message) {
  const text = String(message ?? '').trim();
  if (!text) return null;
  // Cùng nội dung đang hiện thì không chồng thêm (bấm liên tục một nút lỗi).
  const same = items.find((t) => t.tone === tone && t.message === text);
  if (same) return same.id;
  const toast = { id: nextId++, tone, message: text };
  items = [...items, toast].slice(-MAX_TOASTS);
  emit();
  return toast.id;
}

export const toast = {
  error: (message) => push('error', message),
  warning: (message) => push('warning', message),
  success: (message) => push('success', message)
};

// Logic thuần của khung chat trợ lý vận hành (kế hoạch 77) — có test Vitest, không cần DOM.

export const MAX_MESSAGE_CHARS = 1000;
export const HISTORY_TURNS = 10;
const STORAGE_PREFIX = 'assistant_chat_v1:';

/** Câu hỏi gợi ý theo vai trò — nhân viên không có báo cáo doanh thu. */
export const suggestionsFor = (role) => {
  // Đợt 2: trợ lý thi đấu của khách.
  if (role === 'customer') {
    return ['Giải nào đang mở đăng ký?', 'Cuối tuần này có buổi giao lưu nào?', 'Tôi đã đăng ký những giải nào?', 'Vì sao tôi không đăng ký được giải?'];
  }
  const common = ['Hôm nay có bao nhiêu lịch đặt?', 'Món nào sắp hết hàng?', 'Sân nào đang có người chơi?', 'Chuyển sân giữa chừng thì tính tiền thế nào?'];
  if (role === 'admin' || role === 'branch_manager') return ['Doanh thu 7 ngày qua thế nào?', 'Sân nào chạy nhiều nhất?', ...common.slice(0, 2)];
  return common;
};

/** Tên và lời giới thiệu của khung chat theo vai trò. */
export const panelCopyFor = (role) =>
  role === 'customer'
    ? {
        title: 'Trợ lý thi đấu',
        subtitle: 'Chỉ đọc — không tự đăng ký hay rút giúp bạn',
        intro: 'Hỏi về giải đấu, buổi giao lưu, đăng ký và điểm trình của bạn, hoặc vì sao chưa đăng ký được. Câu trả lời kèm link tới trang để bạn tự làm.'
      }
    : {
        title: 'Trợ lý vận hành',
        subtitle: 'Chỉ đọc số liệu — không thay đổi gì trong hệ thống',
        intro: 'Hỏi về số liệu hôm nay, tồn kho, lịch đặt, tình trạng sân hoặc cách làm một nghiệp vụ. Mỗi câu trả lời có số liệu kèm link tới trang gốc để bạn kiểm.'
      };

/** Lịch sử gửi lên server: chỉ các lượt hỏi–đáp đã xong (bỏ lỗi, bỏ tin đang chờ), tối đa N lượt cuối. */
export const toHistoryPayload = (messages, turns = HISTORY_TURNS) =>
  messages
    .filter((m) => !m.error && !m.pending && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .slice(-turns * 2)
    .map((m) => ({ role: m.role, text: m.text }));

/** Chỉ đường dẫn NỘI BỘ của app (bắt đầu bằng một dấu "/", không "//", không giao thức). */
export const isInternalPath = (path) => typeof path === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(path);

/** Nguồn hợp lệ từ server: lọc bỏ mọi thứ không phải đường dẫn nội bộ. */
export const safeSources = (sources) =>
  (Array.isArray(sources) ? sources : []).filter((s) => s && isInternalPath(s.path) && typeof s.label === 'string').slice(0, 6);

/**
 * Markdown tối giản và AN TOÀN cho câu trả lời: chỉ đoạn văn, gạch đầu dòng ("- " / "* " / "1. ") và **đậm**.
 * Trả cấu trúc dữ liệu (không phải HTML) để React tự escape — không bao giờ dangerouslySetInnerHTML.
 *   [{ type: 'p', parts }, { type: 'ul', items: [parts] }],  parts = [{ text, bold }]
 */
export const parseInline = (line) => {
  const parts = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ text: line.slice(last, m.index), bold: false });
    parts.push({ text: m[1], bold: true });
    last = re.lastIndex;
  }
  if (last < line.length) parts.push({ text: line.slice(last), bold: false });
  return parts;
};

export const parseReply = (text) => {
  const blocks = [];
  let list = null;
  let para = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', parts: parseInline(para.join(' ')) });
    para = [];
  };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      flushPara();
      if (!list) {
        list = { type: 'ul', items: [] };
        blocks.push(list);
      }
      list.items.push(parseInline(bullet[1]));
    } else if (!line) {
      flushPara();
      list = null;
    } else {
      list = null;
      // Bỏ ký hiệu tiêu đề markdown nếu model lỡ dùng — giữ chữ.
      para.push(line.replace(/^#{1,6}\s+/, ''));
    }
  }
  flushPara();
  return blocks;
};

/** Câu báo lỗi cho người dùng từ lỗi axios (envelope của app: message + code). */
export const errorText = (err) => {
  const status = err && err.response && err.response.status;
  const body = err && err.response && err.response.data;
  if (body && typeof body.message === 'string' && body.message) return body.message;
  if (!err || !err.response) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  if (status === 429) return 'Trợ lý đang hết lượt, thử lại sau ít phút.';
  return 'Trợ lý đang tạm ngưng, thử lại sau.';
};

// ── Lưu hội thoại trong sessionStorage (theo từng người dùng, mất khi đóng tab) ──

export const storageKey = (userId) => `${STORAGE_PREFIX}${userId || 'anon'}`;

export const loadMessages = (storage, userId) => {
  try {
    const raw = storage && storage.getItem(storageKey(userId));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && !m.pending).slice(-40) : [];
  } catch {
    return [];
  }
};

export const saveMessages = (storage, userId, messages) => {
  try {
    if (storage) storage.setItem(storageKey(userId), JSON.stringify(messages.filter((m) => !m.pending).slice(-40)));
  } catch {
    // sessionStorage có thể bị chặn (chế độ riêng tư) — chat vẫn chạy, chỉ không nhớ sau F5.
  }
};

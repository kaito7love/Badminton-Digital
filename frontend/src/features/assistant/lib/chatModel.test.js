import { describe, expect, test } from 'vitest';
import {
  suggestionsFor,
  panelCopyFor,
  toHistoryPayload,
  isInternalPath,
  safeSources,
  parseReply,
  parseInline,
  errorText,
  loadMessages,
  saveMessages,
  storageKey
} from './chatModel';

describe('gợi ý theo vai trò', () => {
  test('nhân viên không có câu hỏi doanh thu', () => {
    expect(suggestionsFor('employee').join(' ')).not.toMatch(/doanh thu/i);
    expect(suggestionsFor('branch_manager')[0]).toMatch(/Doanh thu/);
  });

  test('đợt 2: khách chỉ có câu hỏi thi đấu, khung chat mang tên "Trợ lý thi đấu"', () => {
    const s = suggestionsFor('customer').join(' ');
    expect(s).toMatch(/giải/i);
    expect(s).not.toMatch(/doanh thu|tồn kho|hết hàng|lịch đặt/i);
    expect(panelCopyFor('customer').title).toBe('Trợ lý thi đấu');
    expect(panelCopyFor('employee').title).toBe('Trợ lý vận hành');
  });
});

describe('lịch sử gửi lên server', () => {
  test('bỏ tin lỗi / đang chờ, giữ N lượt cuối, chỉ role + text', () => {
    const msgs = [
      { role: 'user', text: 'a' },
      { role: 'assistant', text: 'b', sources: [{ path: '/x' }] },
      { role: 'user', text: 'c' },
      { role: 'assistant', text: 'lỗi', error: true },
      { role: 'user', text: 'd' },
      { role: 'assistant', text: '', pending: true }
    ];
    expect(toHistoryPayload(msgs)).toEqual([
      { role: 'user', text: 'a' },
      { role: 'assistant', text: 'b' },
      { role: 'user', text: 'c' },
      { role: 'user', text: 'd' }
    ]);
    expect(toHistoryPayload(msgs, 1)).toEqual([{ role: 'user', text: 'c' }, { role: 'user', text: 'd' }]);
  });
});

describe('chỉ mở đường dẫn nội bộ', () => {
  test.each([
    ['/reports', true],
    ['/bookings?date=2026-12-01', true],
    ['//evil.com', false],
    ['https://evil.com', false],
    ['javascript:alert(1)', false],
    ['reports', false],
    ['/a b', false],
    [null, false]
  ])('%s → %s', (p, ok) => expect(isInternalPath(p)).toBe(ok));

  test('nguồn lạ bị lọc', () => {
    expect(safeSources([{ path: '/reports', label: 'Báo Cáo' }, { path: 'https://x', label: 'x' }, { path: '/y' }, null])).toEqual([{ path: '/reports', label: 'Báo Cáo' }]);
    expect(safeSources('x')).toEqual([]);
  });
});

describe('markdown an toàn', () => {
  test('đoạn văn + danh sách + đậm', () => {
    const blocks = parseReply('Hôm nay có **2** lịch:\n- Sân 1: 06:00–08:00\n- Sân 3: **07:00**\n\nXong.');
    expect(blocks).toEqual([
      { type: 'p', parts: [{ text: 'Hôm nay có ', bold: false }, { text: '2', bold: true }, { text: ' lịch:', bold: false }] },
      { type: 'ul', items: [[{ text: 'Sân 1: 06:00–08:00', bold: false }], [{ text: 'Sân 3: ', bold: false }, { text: '07:00', bold: true }]] },
      { type: 'p', parts: [{ text: 'Xong.', bold: false }] }
    ]);
  });

  test('HTML trong câu trả lời là chữ thường (React tự escape), tiêu đề markdown bị bỏ ký hiệu', () => {
    const blocks = parseReply('## Tiêu đề\n<img src=x onerror=alert(1)>');
    expect(blocks).toEqual([{ type: 'p', parts: [{ text: 'Tiêu đề <img src=x onerror=alert(1)>', bold: false }] }]);
  });

  test('danh sách đánh số, dấu ** lẻ giữ nguyên', () => {
    expect(parseReply('1. a\n2) b')[0].items).toHaveLength(2);
    expect(parseInline('a ** b')).toEqual([{ text: 'a ** b', bold: false }]);
  });
});

describe('câu báo lỗi', () => {
  test('ưu tiên message của server, mất mạng, 429', () => {
    expect(errorText({ response: { status: 503, data: { message: 'Trợ lý ảo chưa được bật.' } } })).toBe('Trợ lý ảo chưa được bật.');
    expect(errorText(new Error('Network Error'))).toMatch(/Không kết nối/);
    expect(errorText({ response: { status: 429, data: {} } })).toMatch(/hết lượt/);
  });
});

describe('lưu hội thoại theo người dùng', () => {
  const mem = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m };
  };

  test('lưu / đọc lại, bỏ tin đang chờ, tách theo người dùng', () => {
    const s = mem();
    saveMessages(s, 7, [{ role: 'user', text: 'a' }, { role: 'assistant', text: '', pending: true }]);
    expect(loadMessages(s, 7)).toEqual([{ role: 'user', text: 'a' }]);
    expect(loadMessages(s, 8)).toEqual([]);
    expect(storageKey(7)).toBe('assistant_chat_v1:7');
  });

  test('dữ liệu hỏng / storage ném lỗi → rỗng, không vỡ', () => {
    const s = mem();
    s.setItem(storageKey(1), '{hỏng');
    expect(loadMessages(s, 1)).toEqual([]);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadMessages(throwing, 1)).toEqual([]);
    expect(() => saveMessages(throwing, 1, [])).not.toThrow();
  });
});

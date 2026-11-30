const { lookupGuide, parseSections, terms } = require('../../src/tools/knowledge');
const { loadConfig } = require('../../src/config');
const { dayKey } = require('../../src/usage/usageStore');

describe('tra tài liệu nghiệp vụ', () => {
  const cases = [
    ['chuyển sân giữa chừng thì tính tiền thế nào', 'Chuyển sân cho khách đang chơi'],
    ['khách đã trả rồi muốn huỷ hoá đơn', 'Huỷ hoá đơn đã thanh toán (void)'],
    ['giam gia tay toi da bao nhieu', 'Giảm giá tay'],
    ['khach dat online tra tien mat nhan tai quay', 'Đơn online của khách nhận tại quầy'],
    ['nhập hàng', 'Nhập hàng và điều chỉnh kho'],
    ['lịch khách đặt bị tự huỷ', 'Lịch khách tự đặt bị tự huỷ (giữ chỗ)']
  ];
  // Công cụ trả 2 đoạn khớp nhất cho model; mục đúng phải nằm trong đó.
  test.each(cases)('"%s" → có mục "%s"', (q, title) => {
    const out = lookupGuide(q);
    expect(out.timThay).toBe(true);
    expect(out.doan.map((d) => d.muc)).toContain(title);
    expect(out.doan.length).toBeLessThanOrEqual(2);
  });

  test('câu không liên quan → không thấy, kèm danh sách mục', () => {
    const out = lookupGuide('thời tiết');
    expect(out.timThay).toBe(false);
    expect(out.cacMucCoSan.length).toBeGreaterThan(15);
  });

  test('parse mục "## " và bỏ từ dừng / dấu', () => {
    expect(parseSections('# T\nx\n## A\n1\n2\n## B\n3')).toEqual([{ title: 'A', body: '1\n2' }, { title: 'B', body: '3' }]);
    expect(terms('Làm sao để Đóng sân?')).toEqual(['dong', 'san']);
  });
});

describe('cấu hình', () => {
  const ok = { ASSISTANT_SHARED_SECRET: 'x'.repeat(32), AI_PROVIDER: 'gemini', AI_API_KEY: 'k', AI_MODEL: 'm' };

  test('đủ biến → cấu hình với mặc định hợp lý', () => {
    const c = loadConfig(ok);
    expect(c.ai).toMatchObject({ provider: 'gemini', model: 'm' });
    expect(c.http).toEqual({ host: '127.0.0.1', port: 5110 });
    expect(c.limits).toMatchObject({ dailyModelCalls: 200, userMessagesPerDay: 100, maxToolSteps: 5 });
    expect(c.app.baseUrl).toBe('http://127.0.0.1:5000');
  });

  test.each([
    [{ ...ok, ASSISTANT_SHARED_SECRET: 'ngan' }, /ASSISTANT_SHARED_SECRET/],
    [{ ...ok, AI_API_KEY: '' }, /AI_API_KEY/],
    [{ ...ok, AI_MODEL: '' }, /AI_MODEL/],
    [{ ...ok, AI_PROVIDER: 'openai' }, /AI_PROVIDER/],
    [{ ...ok, AI_PROVIDER: 'fake', NODE_ENV: 'production' }, /fake/],
    [{ ...ok, APP_BASE_URL: 'ftp://x' }, /APP_BASE_URL/],
    [{ ...ok, ASSISTANT_MAX_TOOL_STEPS: '50' }, /ASSISTANT_MAX_TOOL_STEPS/]
  ])('cấu hình sai → từ chối khởi động (%#)', (env, re) => {
    expect(() => loadConfig(env)).toThrow(re);
  });

  test('adapter giả không cần khoá (ngoài production)', () => {
    expect(loadConfig({ ASSISTANT_SHARED_SECRET: 'x'.repeat(32), AI_PROVIDER: 'fake' }).ai.provider).toBe('fake');
  });
});

test('ngày của bộ đếm theo giờ Việt Nam, không theo giờ máy', () => {
  expect(dayKey(new Date('2026-11-30T16:59:59Z'), 'Asia/Ho_Chi_Minh')).toBe('2026-11-30');
  expect(dayKey(new Date('2026-11-30T17:00:00Z'), 'Asia/Ho_Chi_Minh')).toBe('2026-12-01');
});

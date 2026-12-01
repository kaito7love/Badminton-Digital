// Câu trả lời đọc được từ kết quả công cụ (tools/present.js): mọi công cụ chạy THẬT qua runTool với dữ liệu mẫu từ API
// thật, rồi kiểm chữ người dùng nhận — không JSON, không dữ liệu cá nhân, có đúng con số.
const A = require('../fixtures/appResponses');
const F = require('../fixtures/competitionResponses');
const { runTool, toolsForRole } = require('../../src/tools/registry');
const { presentToolResult, presentToolResults } = require('../../src/tools/present');
const { createFakeProvider } = require('../../src/providers/fake');
const { runChat } = require('../../src/core/loop');

const TZ = 'Asia/Ho_Chi_Minh';
const JSONISH = /[{}[\]"]|\b(?:null|undefined|NaN|true|false)\b|\[object/;
const PII = /Anh Minh|Chị Vy|Anh Tuấn|Nhóm anh Phúc|0911\d{6}|Nguyễn Văn Khách|Trần Thị Bảy|090\d{7}|p-partner-uuid|bd:customer|BD-1-0/;

const ROUTES = {
  '/reports/dashboard': A.dashboard,
  '/reports/revenue': A.revenue,
  '/reports/revenue-breakdown': A.revenueBreakdown,
  '/reports/top-courts': A.topCourts,
  '/reports/top-accessories': A.topAccessories,
  '/inventory/stock-levels': A.stockLevels,
  '/inventory/product-stock-levels': A.productStockLevels,
  '/bookings': A.bookings,
  '/courts': A.courts,
  '/sessions/history': A.sessionHistory,
  '/competition/public/tournaments': F.publicTournaments,
  '/competition/public/sessions': F.publicSessions,
  '/competition/me/tournaments': F.meTournaments,
  '/competition/me/sessions': F.meSessions,
  '/competition/me': F.me
};
const app = {
  async get(ctx, path) {
    if (!(path in ROUTES)) throw new Error(`không mong đợi ${path}`);
    return { data: ROUTES[path], meta: path === '/sessions/history' ? { total: 1 } : undefined };
  }
};
const base = { app, ctx: { authorization: 'Bearer x' }, today: '2026-12-01', timezone: TZ };
const textOf = async (name, role, args = {}) => {
  const r = await runTool({ ...base, name, role, args });
  expect(r.ok).toBe(true);
  return presentToolResult(name, r.result);
};

describe('mọi công cụ → chữ đọc được', () => {
  const staff = toolsForRole('admin').map((t) => [t.name, 'admin']);
  const customer = toolsForRole('customer').map((t) => [t.name, 'customer']);
  const ARGS = { huong_dan_nghiep_vu: { chuDe: 'chuyển sân giữa chừng' }, luat_thi_dau: { chuDe: 'rút đăng ký' } };

  test.each([...staff, ...customer])('%s (%s): không JSON, không dữ liệu cá nhân, không tiêu đề hay bảng markdown', async (name, role) => {
    const text = await textOf(name, role, ARGS[name] || {});
    expect(text.length).toBeGreaterThan(20);
    expect(text).not.toMatch(JSONISH);
    expect(text).not.toMatch(PII);
    expect(text).not.toMatch(/`/);
    expect(text).not.toMatch(/^(?:#|\|)/m);
  });
});

describe('nội dung đúng số liệu', () => {
  test('lịch đặt: đếm theo trạng thái, từng sân, giờ', async () => {
    const t = await textOf('lich_dat', 'employee');
    expect(t).toMatch(/Ngày 01\/12\/2026 có \*\*2 lịch đặt\*\*/);
    expect(t).toMatch(/- Sân số 1 \(Thường\): 06:00–08:00 · đã xác nhận/);
    expect(t).toMatch(/1 chờ xác nhận/);
  });

  test('tồn kho: món sắp hết lên đầu, món còn đủ chỉ đếm; không có món sắp hết → liệt kê tồn kho', async () => {
    const t = await textOf('ton_kho', 'employee');
    expect(t).toBe('Có **1** món đã chạm ngưỡng báo hết:\n\n- Thuê Vợt Badminton Pro (Lượt): còn **3** (ngưỡng 3)\n\n2 mặt hàng khác còn đủ.');
    const none = presentToolResult('ton_kho', { soMatHang: 1, soMatHangSapHet: 0, matHang: [{ ten: 'Cầu', tonKho: 50, nguongBaoHet: 10, sapHet: false }] });
    expect(none).toBe('Không có món nào sắp hết hàng. Tồn kho hiện tại:\n\n- Cầu: còn **50** (ngưỡng 10)');
    expect(presentToolResult('ton_kho', { soMatHang: 0, soMatHangSapHet: 0, matHang: [] })).toBe('Không có món nào sắp hết hàng.');
  });

  test('tình trạng sân: giờ bắt đầu theo giờ Việt Nam', async () => {
    const t = await textOf('tinh_trang_san', 'employee');
    expect(t).toMatch(/\*\*1\/2\*\* sân đang có người chơi/);
    expect(t).toMatch(/Sân số 1 \(Thường\): đang có người chơi \(từ 01:57\)/);
  });

  test('lịch sử phiên: giờ theo múi giờ của sân (lỗi cũ: dùng giờ máy chủ), tổng tiền có dấu chấm', async () => {
    const t = await textOf('lich_su_phien', 'employee');
    expect(t).toMatch(/Sân số 2 \(Thường\): 18:00–19:30 · 90 phút · 170\.000 đ/);
    expect(t).toMatch(/tổng \*\*170\.000 đ\*\*/);
  });

  test('giải đang mở: tên, ngày dd/mm/yyyy, lệ phí, điều kiện, còn chỗ', async () => {
    const t = await textOf('giai_dang_mo', 'customer');
    expect(t).toMatch(/Có \*\*2 giải\*\*, trong đó \*\*1\*\* đang nhận đăng ký/);
    expect(t).toMatch(/\*\*Đôi nam CLB tháng 12 — Chi nhánh 2\*\*.*lệ phí 200\.000 đ\/người.*điểm trình từ 2\.5 đến 4\.5.*đang nhận đăng ký \(còn 4\/16 chỗ\)/);
    expect(t).toMatch(/\*\*Đơn nữ tháng 12\*\* · 06\/12\/2026 · .*miễn phí/);
  });

  test('giao lưu: giờ trước ngày sau', async () => {
    const t = await presentToolResult('giao_luu_sap_toi', require('../../src/tools/competitionSummaries').sessions(F.publicSessions, TZ, { now: new Date('2026-12-01T00:00:00Z') }));
    expect(t).toMatch(/18:30 06\/12\/2026 · đánh đôi · lệ phí 50\.000 đ\/người · đang nhận đăng ký \(còn 4\/12 chỗ\)/);
  });

  test('điểm trình: chưa có → chỉ đường tự chấm; có → điểm đôi, điểm tạm', async () => {
    expect(await textOf('diem_trinh_cua_toi', 'customer')).toMatch(/chưa có điểm trình.*\n\n.*Tự chấm trình/s);
    const rated = presentToolResult('diem_trinh_cua_toi', require('../../src/tools/competitionSummaries').myRating(F.meRated));
    expect(rated).toMatch(/Đánh đôi: \*\*3\.42\*\* \(Trung bình khá\) · 4 trận tính điểm · độ tin cậy 38% · điểm tạm/);
  });

  test('luật thi đấu: tên mục đậm + nội dung, bỏ dấu `', async () => {
    const t = await textOf('luat_thi_dau', 'customer', { chuDe: 'lệ phí và giữ chỗ' });
    expect(t.split('\n')[0]).toBe('**Lệ phí và giữ chỗ 15 phút**');
    expect(t).toMatch(/giữ chỗ 15 phút/);
  });

  test('không tìm thấy mục → liệt kê các mục có sẵn', () => {
    const t = presentToolResult('luat_thi_dau', { timThay: false, doan: [], cacMucCoSan: ['A', 'B'] });
    expect(t).toMatch(/chưa tìm thấy/);
    expect(t).toMatch(/- A\n- B/);
  });

  test('lỗi công cụ / công cụ lạ / dữ liệu hỏng → câu dễ hiểu, không ném', () => {
    expect(presentToolResult('giai_dang_mo', { loi: 'Không lấy được dữ liệu: Tính năng thi đấu chưa được bật.', maLoi: 503 })).toBe(
      'Mình chưa lấy được dữ liệu: Tính năng thi đấu chưa được bật.'
    );
    expect(presentToolResult('cong_cu_la', {})).toMatch(/chưa trình bày được/);
    expect(presentToolResult('lich_dat', { soLich: 2, lich: null })).toMatch(/chưa trình bày được/);
    expect(presentToolResult('lich_dat', null)).toMatch(/chưa lấy được/);
  });

  test('danh sách dài bị cắt và báo còn bao nhiêu', () => {
    const lich = Array.from({ length: 20 }, (_, i) => ({ san: `Sân ${i}`, tu: '06:00', den: '07:00', trangThai: 'đã xác nhận' }));
    const t = presentToolResult('lich_dat', { ngay: '2026-12-01', soLich: 20, demTheoTrangThai: { 'đã xác nhận': 20 }, lich });
    expect(t).toMatch(/… và 5 mục nữa/);
  });

  test('nhiều công cụ trong một vòng → ghép thành một câu trả lời', () => {
    const t = presentToolResults([
      { name: 'lich_dat', result: { ngay: '2026-12-01', soLich: 0 } },
      { name: 'giao_luu_sap_toi', result: { soBuoi: 0 } }
    ]);
    expect(t).toBe('Ngày 01/12/2026 không có lịch đặt nào.\n\nHiện chưa có buổi giao lưu nào sắp tới.');
  });
});

describe('dùng trong luồng chat', () => {
  const usage = { reserveModelCall: async () => true, addTokens: async () => {} };
  const limits = { maxToolSteps: 5, maxHistoryTurns: 6, maxHistoryChars: 6000, dailyModelCalls: 100 };
  const chat = (provider, role, message) => runChat({ provider, usage, limits, system: 's', role, ctx: base.ctx, app, today: base.today, timezone: TZ, history: [], message });

  test('model giả: trả câu đọc được + ghi chú chạy thử, không JSON', async () => {
    const out = await chat(createFakeProvider(), 'customer', 'Giải nào đang mở đăng ký?');
    expect(out.reply).toMatch(/^Có \*\*2 giải\*\*/);
    expect(out.reply).toMatch(/Chế độ chạy thử/);
    expect(out.reply).not.toMatch(/[{}"]/);
  });

  test('model thật gọi công cụ rồi trả câu rỗng → người dùng vẫn nhận dữ liệu đã trình bày', async () => {
    const provider = createFakeProvider({
      script: ({ messages }) => (messages[messages.length - 1].role === 'tool' ? { text: '  ' } : { toolCalls: [{ id: '1', name: 'lich_dat', args: {} }] })
    });
    const out = await chat(provider, 'employee', 'Hôm nay có bao nhiêu lịch?');
    expect(out.reply).toMatch(/có \*\*2 lịch đặt\*\*/);
  });

  test('model trả câu rỗng mà chưa gọi công cụ → câu xin hỏi lại như cũ', async () => {
    const out = await chat(createFakeProvider({ script: () => ({ text: '' }) }), 'employee', 'xin chào');
    expect(out.reply).toMatch(/chưa trả lời được/);
  });
});

// Đợt 2: công cụ thi đấu của khách — rút gọn, luật thi đấu, prompt, lỗi khi dịch vụ thi đấu tắt.
const F = require('../fixtures/competitionResponses');
const C = require('../../src/tools/competitionSummaries');
const { runTool } = require('../../src/tools/registry');
const { lookupCompetitionRules } = require('../../src/tools/knowledge');
const { buildSystemPrompt } = require('../../src/core/prompt');
const { AppCallError } = require('../../src/appClient');

const TZ = 'Asia/Ho_Chi_Minh';
const PII = /Nguyễn Văn Khách|Trần Thị Bảy|090\d{7}|p-partner-uuid|1995|bd:customer/;

describe('rút gọn dữ liệu thi đấu', () => {
  test('giải: mặc định bỏ giải đã kết thúc, sắp theo ngày, đủ điều kiện và chỗ', () => {
    const out = C.tournaments(F.publicTournaments, {});
    expect(out.giai.map((g) => g.id)).toEqual(['t-drawn', 't-open']);
    expect(out.giai[1]).toMatchObject({
      ten: 'Đôi nam CLB tháng 12 — Chi nhánh 2',
      chiNhanh: 'chi nhánh id 2',
      noiDung: 'đôi nam',
      dangKyKemDongDoi: true,
      dieuKien: 'điểm trình từ 2.5 đến 4.5 (mỗi người)',
      lePhiMoiNguoi: 200000,
      trangThai: 'đang nhận đăng ký',
      dangMoDangKy: true,
      daDangKy: 11,
      conCho: 4,
      trang: '/thi-dau/giai/t-open'
    });
    expect(C.tournaments(F.publicTournaments, { onlyOpen: true }).giai.map((g) => g.id)).toEqual(['t-open']);
    expect(C.tournaments(F.publicTournaments, { includeFinished: true }).soGiai).toBe(3);
  });

  test('giao lưu: chỉ buổi đang mở và chưa qua, giờ theo VN', () => {
    const out = C.sessions(F.publicSessions, TZ, { now: new Date('2026-12-01T00:00:00Z') });
    expect(out.buoi).toEqual([
      expect.objectContaining({ id: 's-week', batDau: '2026-12-06 18:30', hinhThuc: 'đánh đôi', lePhiMoiNguoi: 50000, daDangKy: 8, toiDa: 12, conCho: 4, trang: '/thi-dau/giao-luu/s-week' })
    ]);
  });

  test('đăng ký của tôi: trạng thái, thành tích, chờ thứ mấy — không id đồng đội', () => {
    const out = C.myEntries(F.meTournaments, F.meSessions, TZ);
    expect(JSON.stringify(out)).not.toMatch(PII);
    expect(out.giaiCuaToi[0]).toMatchObject({ dangKy: 'đã đăng ký', coDongDoi: true, trangThaiGiai: 'đang nhận đăng ký' });
    expect(out.giaiCuaToi[1].thanhTich).toBe('Đồng hạng 3');
    expect(out.giaoLuuCuaToi[0]).toMatchObject({ dangKy: 'đang trong danh sách chờ', thuTuCho: 2, batDau: '2026-12-06 18:30' });
  });

  test('điểm trình của tôi: không tên / SĐT / năm sinh; chưa có điểm → cần chấm trình', () => {
    const none = C.myRating(F.me);
    expect(JSON.stringify(none)).not.toMatch(PII);
    expect(none).toEqual({ diemDon: null, diemDoi: null, daKhaiGioiTinh: false, canChamTrinh: true });
    const rated = C.myRating(F.meRated);
    expect(JSON.stringify(rated)).not.toMatch(PII);
    expect(rated.diemDoi).toEqual({ diem: 3.42, trinhDo: 'Trung bình khá', soTranTinhDiem: 4, doTinCayPhanTram: 38, tamThoi: true, daXacNhan: false });
    expect(rated.canChamTrinh).toBe(false);
  });
});

describe('công cụ thi đấu chạy qua app chính', () => {
  const calls = [];
  let mode = 'ok';
  const app = {
    async get(ctx, path, query, opts) {
      calls.push({ path, branchId: opts && opts.branchId, ctxBranch: ctx.branchId });
      if (mode === 'off') throw new AppCallError('Tính năng thi đấu chưa được bật.', { status: 503, code: 'COMPETITION_DISABLED' });
      const map = {
        '/competition/public/tournaments': F.publicTournaments,
        '/competition/public/sessions': F.publicSessions,
        '/competition/me/tournaments': F.meTournaments,
        '/competition/me/sessions': F.meSessions,
        '/competition/me': F.me
      };
      return { data: map[path] };
    }
  };
  const base = { app, ctx: { authorization: 'Bearer c' }, today: '2026-12-01', timezone: TZ, role: 'customer' };
  beforeEach(() => { calls.length = 0; mode = 'ok'; });

  test('đăng ký của tôi gọi đúng hai đường /me, không chi nhánh', async () => {
    const r = await runTool({ ...base, name: 'dang_ky_cua_toi', args: {} });
    expect(r.ok).toBe(true);
    expect(r.link).toBe('/my-tournaments');
    expect(calls.map((c) => c.path).sort()).toEqual(['/competition/me/sessions', '/competition/me/tournaments']);
    expect(calls.every((c) => !c.branchId && !c.ctxBranch)).toBe(true);
  });

  // Lỗi tìm được khi chạy thật (01/12): công cụ đọc nhầm `ctx.args` → 500. Chạy MỌI công cụ của khách qua runTool.
  test.each([
    ['giai_dang_mo', {}, '/thi-dau'],
    ['giai_dang_mo', { chiDangMoDangKy: true, gomGiaiDaXong: false }, '/thi-dau'],
    ['giao_luu_sap_toi', {}, '/thi-dau'],
    ['diem_trinh_cua_toi', {}, '/my-rating'],
    ['luat_thi_dau', { chuDe: 'rút đăng ký' }, null]
  ])('%s %j chạy được qua runTool', async (name, args, link) => {
    const r = await runTool({ ...base, name, args });
    expect(r.ok).toBe(true);
    expect(r.link).toBe(link);
  });

  test('giai_dang_mo chiDangMoDangKy=true chỉ trả giải đang mở', async () => {
    const r = await runTool({ ...base, name: 'giai_dang_mo', args: { chiDangMoDangKy: true } });
    expect(r.result.giai.map((g) => g.id)).toEqual(['t-open']);
  });

  test('khách gửi chiNhanhId / tham số lạ → sai schema', async () => {
    expect((await runTool({ ...base, name: 'giai_dang_mo', args: { chiNhanhId: 1 } })).ok).toBe(false);
    expect((await runTool({ ...base, name: 'diem_trinh_cua_toi', args: { playerId: 'x' } })).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  test('khách gọi công cụ nhân viên → từ chối, không gọi app', async () => {
    const r = await runTool({ ...base, name: 'lich_dat', args: {} });
    expect(r.result.loi).toMatch(/không có cho vai trò/);
    expect(calls).toHaveLength(0);
  });

  test('dịch vụ thi đấu tắt → lỗi rõ ràng, không ném', async () => {
    mode = 'off';
    const r = await runTool({ ...base, name: 'giai_dang_mo', args: {} });
    expect(r).toEqual({ ok: false, link: null, result: { loi: 'Không lấy được dữ liệu: Tính năng thi đấu chưa được bật.', maLoi: 503 } });
  });
});

describe('luật thi đấu', () => {
  test.each([
    ['vì sao tôi không đăng ký được giải, nó báo chưa có điểm trình', 'Vì sao không đăng ký được: chưa có điểm trình'],
    ['rút đăng ký sau khi bốc thăm', 'Rút đăng ký giải'],
    ['lệ phí trả thế nào, giữ chỗ bao lâu', 'Lệ phí và giữ chỗ 15 phút'],
    ['đồng đội chưa có tài khoản thì đăng ký sao', 'Đăng ký kèm đồng đội (đôi cặp cố định)'],
    ['bảng xếp hạng tính thế nào', 'Bảng xếp hạng'],
    ['giải nam nữ mà chưa khai giới tính', 'Vì sao không đăng ký được: điều kiện của giải']
  ])('"%s" → có mục "%s"', (q, title) => {
    const out = lookupCompetitionRules(q);
    expect(out.doan.map((d) => d.muc)).toContain(title);
  });
});

test('prompt theo vai trò: khách nhận prompt thi đấu, nhân viên giữ prompt vận hành', () => {
  const c = buildSystemPrompt({ role: 'customer', today: '2026-12-01', nowTime: '10:00', timezone: TZ, branchId: null });
  expect(c).toMatch(/Trợ lý thi đấu/);
  expect(c).not.toMatch(/Trợ lý vận hành/);
  const s = buildSystemPrompt({ role: 'employee', today: '2026-12-01', nowTime: '10:00', timezone: TZ, branchId: 1 });
  expect(s).toMatch(/Trợ lý vận hành/);
});

const F = require('../fixtures/appResponses');
const S = require('../../src/tools/summaries');
const { toolsForRole, runTool, schemaFor, TOOLS } = require('../../src/tools/registry');
const { AppCallError } = require('../../src/appClient');

const PII = /Anh Minh|Chị Vy|Nhóm anh Phúc|Anh Tuấn|Quản Trị Viên|0911000|fullName|phone|employeeName/;
const TZ = 'Asia/Ho_Chi_Minh';

describe('rút gọn kết quả — không lọt dữ liệu cá nhân', () => {
  test('lịch đặt: chỉ sân, giờ, trạng thái; đếm theo trạng thái', () => {
    const out = S.bookings(F.bookings);
    expect(JSON.stringify(out)).not.toMatch(PII);
    expect(out.lich[0]).toEqual({ san: 'Sân số 1 (Thường)', ngay: '2026-12-01', tu: '06:00', den: '08:00', trangThai: 'đã xác nhận' });
    expect(out.demTheoTrangThai).toEqual({ 'đã xác nhận': 1, 'chờ xác nhận': 1 });
  });

  test('doanh thu: số thật, sắp theo ngày, tổng; bỏ danh sách giảm giá có tên nhân viên', () => {
    const out = S.revenue(F.revenue, F.revenueBreakdown);
    expect(JSON.stringify(out)).not.toMatch(PII);
    expect(out.theoKy.map((r) => r.ky)).toEqual(['2026-11-27', '2026-11-28', '2026-11-29']);
    expect(out.tongDoanhThu).toBe(4450000);
    expect(out.tongGiaoDich).toBe(3);
    expect(out.theoNguon).toEqual({ 'bán hàng (quầy và online)': 4475000, 'giảm giá': -25000 });
  });

  test('sân: không có tên khách đang chơi, giờ bắt đầu theo giờ VN', () => {
    const out = S.courts(F.courts, TZ);
    expect(JSON.stringify(out)).not.toMatch(PII);
    expect(out[0]).toMatchObject({ san: 'Sân số 1 (Thường)', hienTai: 'đang có người chơi', batDauChoiLuc: '01:57', giaGioCaoDiem: 90000 });
    expect(out[1]).toMatchObject({ hienTai: 'trống', batDauChoiLuc: null });
  });

  test('lịch sử phiên: tiền và đồ gọi kèm, không tên khách', () => {
    const out = S.sessionHistory(F.sessionHistory, { total: 1 }, TZ);
    expect(JSON.stringify(out)).not.toMatch(PII);
    expect(out.phien[0]).toMatchObject({ batDau: '18:00', ketThuc: '19:30', soPhut: 90, tienSan: 120000, tongTien: 170000, doGoiKem: ['Cầu lông Yonex King (Quả) × 2'] });
  });

  test('tồn kho: đánh dấu sắp hết khi tồn ≤ ngưỡng, lọc được', () => {
    const all = S.stock(F.stockLevels, F.productStockLevels, { onlyLow: false });
    expect(all.soMatHang).toBe(3);
    expect(all.soMatHangSapHet).toBe(1);
    const low = S.stock(F.stockLevels, F.productStockLevels, { onlyLow: true });
    expect(low.matHang.map((m) => m.ten)).toEqual(['Thuê Vợt Badminton Pro (Lượt)']);
    expect(all.matHang[2].ten).toBe('Vợt Yonex Astrox 100ZZ · Đen Cam');
  });

  test('top sân: giờ chơi làm tròn 1 chữ số', () => {
    expect(S.topCourts(F.topCourts)[1]).toEqual({ san: 'Sân số 3 (Thường)', soPhien: 1, soGioChoi: 1.5 });
  });
});

describe('bộ công cụ theo vai trò', () => {
  const names = (role) => toolsForRole(role).map((t) => t.name);

  test('nhân viên không có công cụ báo cáo / doanh thu', () => {
    expect(names('employee')).toEqual(['ton_kho', 'lich_dat', 'tinh_trang_san', 'lich_su_phien', 'huong_dan_nghiep_vu']);
  });

  test('quản lý và admin có đủ 9 công cụ', () => {
    expect(names('branch_manager')).toHaveLength(9);
    expect(names('admin')).toHaveLength(9);
  });

  test('khách (đợt 2) chỉ có 5 công cụ thi đấu; nhân viên không có công cụ của khách và ngược lại', () => {
    expect(names('customer')).toEqual(['giai_dang_mo', 'giao_luu_sap_toi', 'dang_ky_cua_toi', 'diem_trinh_cua_toi', 'luat_thi_dau']);
    for (const r of ['admin', 'branch_manager', 'employee']) expect(names(r).filter((n) => names('customer').includes(n))).toEqual([]);
    for (const t of toolsForRole('customer')) expect(t.parameters.properties.chiNhanhId).toBeUndefined();
    expect(names('guest')).toEqual([]);
  });

  test('chỉ admin thấy tham số chiNhanhId', () => {
    const doanhThu = TOOLS.find((t) => t.name === 'doanh_thu');
    expect(schemaFor(doanhThu, 'admin').properties.chiNhanhId).toBeDefined();
    expect(schemaFor(doanhThu, 'branch_manager').properties.chiNhanhId).toBeUndefined();
    for (const t of toolsForRole('admin')) expect(t.parameters.additionalProperties).toBe(false);
  });
});

describe('runTool', () => {
  const calls = [];
  const app = {
    async get(ctx, path, query, opts) {
      calls.push({ path, query, branchId: opts && opts.branchId, auth: ctx.authorization });
      if (path === '/bookings') return { data: F.bookings };
      if (path === '/reports/revenue') return { data: F.revenue };
      if (path === '/reports/revenue-breakdown') return { data: F.revenueBreakdown };
      if (path === '/reports/dashboard') throw new AppCallError('Nhân viên không được phép thao tác tại chi nhánh này.', { status: 403 });
      throw new Error(`không mong đợi ${path}`);
    }
  };
  const base = { app, ctx: { authorization: 'Bearer x' }, today: '2026-12-01', timezone: TZ };
  beforeEach(() => { calls.length = 0; });

  test('công cụ ngoài quyền của vai trò → lỗi, không gọi app', async () => {
    const r = await runTool({ ...base, name: 'doanh_thu', args: {}, role: 'employee' });
    expect(r.ok).toBe(false);
    expect(r.result.loi).toMatch(/không có cho vai trò/);
    expect(calls).toHaveLength(0);
  });

  test('tham số lạ / sai kiểu bị từ chối theo schema', async () => {
    expect((await runTool({ ...base, name: 'lich_dat', args: { ngay: '2026-12-01', sql: 'DROP' }, role: 'employee' })).ok).toBe(false);
    expect((await runTool({ ...base, name: 'lich_dat', args: { trangThai: 'deleted' }, role: 'employee' })).ok).toBe(false);
    expect((await runTool({ ...base, name: 'lich_dat', args: { chiNhanhId: 2 }, role: 'branch_manager' })).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  test('ngày không tồn tại, khoảng ngược, quá 366 ngày → lỗi', async () => {
    const bad = [{ ngay: '2026-02-30' }, { tuNgay: '2026-12-01', denNgay: '2026-11-01' }, { tuNgay: '2024-01-01', denNgay: '2026-01-01' }];
    for (const args of bad) {
      const name = args.ngay ? 'lich_dat' : 'doanh_thu';
      const r = await runTool({ ...base, name, args, role: 'admin' });
      expect(r.ok).toBe(false);
    }
    expect(calls).toHaveLength(0);
  });

  test('mặc định doanh thu = 7 ngày tới hôm nay; admin chọn chi nhánh được truyền xuống', async () => {
    const r = await runTool({ ...base, name: 'doanh_thu', args: { chiNhanhId: 2 }, role: 'admin' });
    expect(r.ok).toBe(true);
    expect(r.link).toBe('/reports');
    expect(r.result).toMatchObject({ tuNgay: '2026-11-25', denNgay: '2026-12-01', tongDoanhThu: 4450000 });
    expect(calls.map((c) => [c.path, c.query.from, c.query.to, c.branchId])).toEqual([
      ['/reports/revenue', '2026-11-25', '2026-12-01', 2],
      ['/reports/revenue-breakdown', '2026-11-25', '2026-12-01', 2]
    ]);
    expect(calls.every((c) => c.auth === 'Bearer x')).toBe(true);
  });

  test('app chính từ chối (403) → báo "Hệ thống từ chối", không ném', async () => {
    const r = await runTool({ ...base, name: 'tong_quan_hom_nay', args: {}, role: 'branch_manager' });
    expect(r.ok).toBe(false);
    expect(r.result).toEqual({ loi: 'Hệ thống từ chối: Nhân viên không được phép thao tác tại chi nhánh này.', maLoi: 403 });
  });

  test('lịch đặt mặc định hôm nay, không lọt tên khách', async () => {
    const r = await runTool({ ...base, name: 'lich_dat', args: {}, role: 'employee' });
    expect(calls[0].query).toMatchObject({ date: '2026-12-01', sort: 'asc' });
    expect(JSON.stringify(r.result)).not.toMatch(PII);
  });
});

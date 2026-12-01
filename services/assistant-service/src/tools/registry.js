// Bộ công cụ CHỈ ĐỌC của trợ lý vận hành (kế hoạch 77 §3). Server chọn công cụ theo vai trò TRƯỚC khi gọi model:
// model không thấy công cụ ngoài quyền nên không thể "thử". Lớp chặn thứ hai vẫn là app chính (route gác vai trò/chi nhánh).
const Ajv = require('ajv');
const S = require('./summaries');
const C = require('./competitionSummaries');
const { lookupGuide, lookupCompetitionRules } = require('./knowledge');

const STAFF = ['admin', 'branch_manager', 'employee'];
const MANAGERS = ['admin', 'branch_manager'];
const CUSTOMER = ['customer'];
const MAX_RANGE_DAYS = 366;

const DATE = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Ngày dạng YYYY-MM-DD' };
const BRANCH = {
  type: 'integer',
  minimum: 1,
  maximum: 2147483647,
  description: 'Chỉ admin: id chi nhánh muốn xem (bỏ trống = chi nhánh đang chọn trên giao diện, hoặc cả chuỗi nếu chưa chọn)'
};

const isRealDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const addDays = (day, n) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

class ToolInputError extends Error {}

const checkDates = (args, today) => {
  for (const k of ['tuNgay', 'denNgay', 'ngay']) {
    if (args[k] !== undefined && !isRealDate(args[k])) throw new ToolInputError(`${k} không phải ngày hợp lệ (YYYY-MM-DD)`);
  }
  const to = args.denNgay || today;
  const from = args.tuNgay || addDays(to, -6);
  if (from > to) throw new ToolInputError('tuNgay không được sau denNgay');
  if (daysBetween(from, to) > MAX_RANGE_DAYS) throw new ToolInputError(`Khoảng ngày tối đa ${MAX_RANGE_DAYS} ngày`);
  return { from, to };
};

const TOOLS = [
  {
    name: 'tong_quan_hom_nay',
    description: 'Tổng quan hôm nay của chi nhánh: doanh thu hôm nay, số sân, số sân đang có người chơi, tỷ lệ sân đang chơi, số mặt hàng sắp hết.',
    roles: MANAGERS,
    params: {},
    link: '/dashboard',
    async run({ app, ctx, branchId }) {
      const { data } = await app.get(ctx, '/reports/dashboard', {}, { branchId });
      return S.dashboard(data || {});
    }
  },
  {
    name: 'doanh_thu',
    description:
      'Doanh thu theo khoảng ngày (mặc định 7 ngày gần nhất tới hôm nay), gộp theo ngày/tuần/tháng, kèm tổng và cơ cấu theo nguồn (tiền sân, đồ gọi kèm, bán hàng, lệ phí thi đấu, giảm giá). Muốn so sánh hai kỳ thì gọi hai lần.',
    roles: MANAGERS,
    params: {
      tuNgay: DATE,
      denNgay: DATE,
      gopTheo: { type: 'string', enum: ['daily', 'weekly', 'monthly'], description: 'daily = theo ngày (mặc định), weekly = theo tuần, monthly = theo tháng' }
    },
    link: '/reports',
    async run({ app, ctx, args, today, branchId }) {
      const { from, to } = checkDates(args, today);
      const period = args.gopTheo || 'daily';
      const [rev, br] = await Promise.all([
        app.get(ctx, '/reports/revenue', { period, from, to }, { branchId }),
        app.get(ctx, '/reports/revenue-breakdown', { period, from, to }, { branchId })
      ]);
      return { tuNgay: from, denNgay: to, gopTheo: period, ...S.revenue(rev.data, br.data) };
    }
  },
  {
    name: 'san_chay_nhieu',
    description: 'Xếp hạng sân theo số phiên chơi (tính trên toàn bộ dữ liệu, không lọc theo ngày).',
    roles: MANAGERS,
    params: {},
    link: '/reports',
    async run({ app, ctx, branchId }) {
      const { data } = await app.get(ctx, '/reports/top-courts', {}, { branchId });
      return { pham_vi: 'toàn bộ thời gian', san: S.topCourts(data) };
    }
  },
  {
    name: 'mon_ban_chay',
    description: 'Xếp hạng đồ gọi kèm khi chơi (cầu, thuê vợt, nước…) theo số lượng bán và doanh thu (toàn bộ thời gian).',
    roles: MANAGERS,
    params: {},
    link: '/reports',
    async run({ app, ctx, branchId }) {
      const { data } = await app.get(ctx, '/reports/top-accessories', {}, { branchId });
      return { pham_vi: 'toàn bộ thời gian', mon: S.topItems(data) };
    }
  },
  {
    name: 'ton_kho',
    description: 'Tồn kho hiện tại của chi nhánh: đồ dịch vụ tại sân và hàng bán lẻ, kèm ngưỡng báo hết. Đặt chiSapHet=true để chỉ lấy món sắp hết.',
    roles: STAFF,
    params: { chiSapHet: { type: 'boolean', description: 'true = chỉ trả các món đã chạm ngưỡng báo hết' } },
    link: '/accessories',
    async run({ app, ctx, args, branchId }) {
      const [extras, products] = await Promise.all([
        app.get(ctx, '/inventory/stock-levels', {}, { branchId }),
        app.get(ctx, '/inventory/product-stock-levels', {}, { branchId })
      ]);
      return S.stock(extras.data, products.data, { onlyLow: args.chiSapHet === true });
    }
  },
  {
    name: 'lich_dat',
    description: 'Lịch đặt sân của một ngày (mặc định hôm nay), có thể lọc theo trạng thái. Không có tên/số điện thoại khách — muốn xem thì mở trang Lịch đặt.',
    roles: STAFF,
    params: {
      ngay: DATE,
      trangThai: { type: 'string', enum: ['pending', 'confirmed', 'cancelled', 'completed'], description: 'pending = chờ xác nhận, confirmed = đã xác nhận, cancelled = đã huỷ, completed = đã chơi xong' }
    },
    link: '/bookings',
    async run({ app, ctx, args, today, branchId }) {
      checkDates(args, today);
      const date = args.ngay || today;
      const { data } = await app.get(ctx, '/bookings', { date, status: args.trangThai, sort: 'asc' }, { branchId });
      return { ngay: date, ...S.bookings(data) };
    }
  },
  {
    name: 'tinh_trang_san',
    description: 'Tình trạng từng sân ngay lúc này: hoạt động/bảo trì, đang có người chơi hay trống, giờ bắt đầu chơi, giá giờ cao điểm và giờ thường.',
    roles: STAFF,
    params: {},
    link: '/courts',
    async run({ app, ctx, timezone, branchId }) {
      const { data } = await app.get(ctx, '/courts', {}, { branchId });
      return { san: S.courts(data, timezone) };
    }
  },
  {
    name: 'lich_su_phien',
    description: 'Các phiên chơi đã đóng (đã tính tiền) trong một ngày (mặc định hôm nay): sân, giờ, số phút, tiền sân, đồ gọi kèm, tổng tiền, trạng thái hoá đơn.',
    roles: STAFF,
    params: { ngay: DATE },
    link: '/history',
    async run({ app, ctx, args, today, timezone, branchId }) {
      checkDates(args, today);
      const date = args.ngay || today;
      const { data, meta } = await app.get(ctx, '/sessions/history', { date, limit: 50 }, { branchId });
      return { ngay: date, ...S.sessionHistory(data, meta, timezone) };
    }
  },
  {
    name: 'huong_dan_nghiep_vu',
    description:
      'Tra tài liệu nghiệp vụ của sân (mở sân, gọi thêm đồ, chuyển sân, đóng sân và tính tiền, thanh toán, huỷ hoá đơn, giảm giá, đặt lịch, bán lẻ, đơn online, nhập hàng, thi đấu). Trả các đoạn liên quan nhất.',
    roles: STAFF,
    params: { chuDe: { type: 'string', minLength: 2, maxLength: 200, description: 'Việc cần hướng dẫn, ví dụ "chuyển sân giữa chừng"' } },
    required: ['chuDe'],
    link: null,
    async run({ args }) {
      return lookupGuide(args.chuDe);
    }
  },

  // ── Đợt 2: trợ lý thi đấu cho KHÁCH đã đăng nhập (qua cổng thi đấu sẵn có của app chính) ──
  {
    name: 'giai_dang_mo',
    description:
      'Danh sách giải đấu của sân (mặc định: chưa kết thúc), kèm nội dung đơn/đôi, ngày, lệ phí mỗi người, điều kiện điểm trình, đang nhận đăng ký không, số đã đăng ký, còn chỗ. Đặt chiDangMoDangKy=true để chỉ lấy giải đang nhận đăng ký.',
    roles: CUSTOMER,
    params: {
      chiDangMoDangKy: { type: 'boolean', description: 'true = chỉ giải đang nhận đăng ký' },
      gomGiaiDaXong: { type: 'boolean', description: 'true = lấy cả giải đã kết thúc / đã huỷ' }
    },
    link: '/thi-dau',
    async run({ app, ctx, args }) {
      const { data } = await app.get(ctx, '/competition/public/tournaments');
      return C.tournaments(data, { onlyOpen: args.chiDangMoDangKy === true, includeFinished: args.gomGiaiDaXong === true });
    }
  },
  {
    name: 'giao_luu_sap_toi',
    description: 'Các buổi giao lưu sắp tới / đang mở: giờ bắt đầu, đánh đơn hay đôi, lệ phí, đang nhận đăng ký không, số đã đăng ký, danh sách chờ, còn chỗ.',
    roles: CUSTOMER,
    params: {},
    link: '/thi-dau',
    async run({ app, ctx, timezone }) {
      const { data } = await app.get(ctx, '/competition/public/sessions');
      return C.sessions(data, timezone);
    }
  },
  {
    name: 'dang_ky_cua_toi',
    description: 'Các giải và buổi giao lưu mà CHÍNH khách đang chat đã đăng ký: trạng thái đăng ký (đã đăng ký / chờ / giữ chỗ chờ trả tiền), trận sắp tới, thành tích.',
    roles: CUSTOMER,
    params: {},
    link: '/my-tournaments',
    async run({ app, ctx, timezone }) {
      const [t, s] = await Promise.all([app.get(ctx, '/competition/me/tournaments'), app.get(ctx, '/competition/me/sessions')]);
      return C.myEntries(t.data, s.data, timezone);
    }
  },
  {
    name: 'diem_trinh_cua_toi',
    description: 'Điểm trình của CHÍNH khách (đơn và đôi): điểm, trình độ, số trận tính điểm, độ tin cậy, điểm tạm hay đã xác nhận; đã khai giới tính chưa. Dùng để giải thích vì sao không đăng ký được giải.',
    roles: CUSTOMER,
    params: {},
    link: '/my-rating',
    async run({ app, ctx }) {
      const { data } = await app.get(ctx, '/competition/me');
      return C.myRating(data);
    }
  },
  {
    name: 'luat_thi_dau',
    description:
      'Tra luật thi đấu: cách đăng ký giải, điều kiện (điểm trình, giới tính), đồng đội, lệ phí và giữ chỗ 15 phút, rút đăng ký, buổi giao lưu, điểm trình, bảng xếp hạng, quyền riêng tư hồ sơ. Trả các đoạn liên quan nhất.',
    roles: CUSTOMER,
    params: { chuDe: { type: 'string', minLength: 2, maxLength: 200, description: 'Điều cần hỏi, ví dụ "rút đăng ký sau khi bốc thăm"' } },
    required: ['chuDe'],
    link: null,
    async run({ args }) {
      return lookupCompetitionRules(args.chuDe);
    }
  }
];

const ajv = new Ajv({ allErrors: false, strict: true });

const schemaFor = (tool, role) => {
  const properties = { ...tool.params };
  // Chỉ admin được chọn chi nhánh; với vai trò khác tham số này không tồn tại (gửi lên = sai schema).
  if (role === 'admin' && tool.roles.includes('admin') && tool.name !== 'huong_dan_nghiep_vu') properties.chiNhanhId = BRANCH;
  return { type: 'object', properties, required: tool.required || [], additionalProperties: false };
};

const validators = new Map();
const validatorFor = (tool, role) => {
  const key = `${tool.name}:${role === 'admin' ? 'admin' : 'other'}`;
  if (!validators.has(key)) validators.set(key, ajv.compile(schemaFor(tool, role)));
  return validators.get(key);
};

/** Công cụ cho một vai trò, dạng gửi cho nhà cung cấp AI. */
const toolsForRole = (role) =>
  TOOLS.filter((t) => t.roles.includes(role)).map((t) => ({ name: t.name, description: t.description, parameters: schemaFor(t, role) }));

/**
 * Chạy một lời gọi công cụ của model. Không bao giờ ném — lỗi trả về dạng { loi } để model nói lại cho người dùng.
 * Trả { result, link, ok }.
 */
const runTool = async ({ name, args, role, app, ctx, today, timezone }) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool || !tool.roles.includes(role)) {
    return { ok: false, link: null, result: { loi: 'Công cụ này không có cho vai trò của bạn.' } };
  }
  const input = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const validate = validatorFor(tool, role);
  if (!validate(input)) {
    const e = validate.errors[0];
    return { ok: false, link: null, result: { loi: `Tham số không hợp lệ: ${e.instancePath || '(gốc)'} ${e.message}` } };
  }
  try {
    const result = await tool.run({ app, ctx: { ...ctx, timezone }, args: input, today, timezone, branchId: input.chiNhanhId });
    return { ok: true, link: tool.link, result };
  } catch (err) {
    if (err instanceof ToolInputError) return { ok: false, link: null, result: { loi: err.message } };
    if (err && err.name === 'AppCallError') {
      const denied = err.status === 403 || err.status === 401;
      return {
        ok: false,
        link: null,
        result: { loi: denied ? `Hệ thống từ chối: ${err.message}` : `Không lấy được dữ liệu: ${err.message}`, maLoi: err.status || null }
      };
    }
    throw err;
  }
};

module.exports = { TOOLS, toolsForRole, runTool, schemaFor, isRealDate, addDays, STAFF, MANAGERS, CUSTOMER };

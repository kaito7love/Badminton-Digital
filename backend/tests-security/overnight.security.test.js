// Kế hoạch 71 · E5 (mở rộng): mọi tình huống quanh NỬA ĐÊM, trên DB thử đã migrate + seed. Mục đích là TÌM LỖI,
// không phải chạy ca đẹp: lịch vắt qua 0h, giờ "24:00", sửa lịch thành qua đêm, hỏi lịch trống bằng khung ngược,
// ranh giới "hôm nay" theo giờ chi nhánh khi UTC còn ở ngày hôm trước, cửa sổ đặt trước 14 ngày lúc 23:59 / 00:01,
// phiên chơi quá nửa đêm (tiền sân, chuyển sân) và doanh thu rơi vào ngày nào.
//
// Đồng hồ: `setVenueClock(ngày, giờ)` chỉ dời `Date` (đồng hồ vẫn trôi theo giờ thật); setTimeout/nextTick… là thật
// vì driver MySQL và supertest cần chúng. Server chạy trong cùng tiến trình nên thấy cùng đồng hồ. Ngày thử D được
// chọn ngẫu nhiên 40–400 ngày tới để các lần chạy không đè lên nhau; mọi lịch tạo ra được huỷ ở cuối.
const crypto = require('crypto');
const { api, tokenForCurrent, sequelize, DEMO } = require('./helpers');
const AuthService = require('../src/services/AuthService');
const BookingService = require('../src/services/BookingService');
const { User } = require('../src/models');

const REAL_TIMER_APIS = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'];
const setVenueClock = (date, time) => {
  jest.useFakeTimers({ now: new Date(`${date}T${time}:00+07:00`), advanceTimers: true, doNotFake: REAL_TIMER_APIS });
};

const vnDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ms));
const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const D = addDays(vnDate(Date.now()), 40 + crypto.randomInt(360));
const D1 = addDays(D, 1);

const randomPhone = () => `09${String(crypto.randomInt(10 ** 8)).padStart(8, '0')}`;
const newCustomer = async () => {
  const phone = randomPhone();
  await AuthService.register({ fullName: `Khuya ${phone}`, phone, password: 'Cam-Bien-Gio-2026' });
  const user = await User.findOne({ where: { phone } });
  return { id: user.id, email: user.email, role: 'customer', phone };
};
// Token ký theo đồng hồ HIỆN TẠI (giả) — gọi lại sau mỗi lần dời đồng hồ, token 15 phút sẽ hết hạn sau bước nhảy.
const auth = async (who) => `Bearer ${await tokenForCurrent(typeof who === 'string' ? DEMO[who] : who)}`;
const q = (sql, replacements = []) => sequelize.query(sql, { replacements, type: 'SELECT' });

const created = []; // id lịch cần huỷ ở cuối
const book = async (who, body) => {
  const res = await api().post('/api/v1/bookings').set('Authorization', await auth(who)).send(body);
  if (res.status === 201) created.push(res.body.data.id);
  return res;
};

let courts; // sân đang hoạt động của CN1
let peak; // { start, end } giờ cao điểm (số giờ)
beforeAll(async () => {
  courts = await q("SELECT id, peak_price_per_hour AS peak, offpeak_price_per_hour AS offpeak FROM courts WHERE branch_id = 1 AND status = 'active' ORDER BY id");
  const [row] = await q("SELECT value FROM settings WHERE `key` = 'operating_hours'");
  const value = typeof row?.value === 'string' ? JSON.parse(row.value) : row?.value || {};
  peak = { start: Number(String(value.peak_start || '17:00').split(':')[0]), end: Number(String(value.peak_end || '22:00').split(':')[0]) };
});

afterEach(() => jest.useRealTimers());

afterAll(async () => {
  jest.useRealTimers();
  const header = await auth('employeeCn1');
  for (const id of created) await api().delete(`/api/v1/bookings/${id}`).set('Authorization', header);
  await sequelize.close();
});

describe('Đặt lịch vắt qua nửa đêm', () => {
  // Khung gửi lên → mong đợi 400 (không lịch nào được tạo), cho cả nhân viên lẫn khách.
  const overnight = [
    ['23:00 → 01:00 (qua đêm)', '23:00', '01:00'],
    ['22:00 → 00:00', '22:00', '00:00'],
    ['22:00 → 24:00 (giờ không tồn tại)', '22:00', '24:00'],
    ['23:59 → 00:59', '23:59', '00:59'],
    ['22:30 → 23:30 (quá giờ đóng cửa)', '22:30', '23:30'],
    ['23:00 → 23:59 (sau giờ đóng cửa)', '23:00', '23:59'],
    ['00:00 → 01:00 (trước giờ mở cửa)', '00:00', '01:00'],
    ['22:00:00 → 22:00:30 (0 phút)', '22:00:00', '22:00:30'],
    ['22:00 → 22:00 (bằng nhau)', '22:00', '22:00']
  ];

  test.each(overnight)('nhân viên đặt %s → 400, không tạo lịch', async (_label, startTime, endTime) => {
    setVenueClock(addDays(D, -1), '10:00');
    const courtId = courts[0].id;
    const [{ n: before }] = await q('SELECT COUNT(*) AS n FROM bookings WHERE court_id = ? AND booking_date IN (?, ?)', [courtId, D, D1]);
    const res = await book('employeeCn1', { courtId, bookingDate: D, startTime, endTime, customerName: 'Khách Khuya' });
    expect(res.status).toBe(400);
    const [{ n: after }] = await q('SELECT COUNT(*) AS n FROM bookings WHERE court_id = ? AND booking_date IN (?, ?)', [courtId, D, D1]);
    expect(Number(after)).toBe(Number(before));
  });

  test.each(overnight)('khách đặt %s → 400', async (_label, startTime, endTime) => {
    setVenueClock(addDays(D, -1), '10:00');
    const customer = await newCustomer();
    const res = await book(customer, { courtId: courts[0].id, bookingDate: D, startTime, endTime });
    expect(res.status).toBe(400);
  });

  test('đối chứng: 22:00–23:00 ngày D và 05:00–06:00 ngày D+1 cùng sân đều đặt được, không bị coi là trùng', async () => {
    setVenueClock(addDays(D, -1), '10:00');
    const courtId = courts[1].id;
    const late = await book('employeeCn1', { courtId, bookingDate: D, startTime: '22:00', endTime: '23:00', customerName: 'Khách Khuya' });
    expect(late.status).toBe(201);
    const early = await book('employeeCn1', { courtId, bookingDate: D1, startTime: '05:00', endTime: '06:00', customerName: 'Khách Sớm' });
    expect(early.status).toBe(201);
  });
});

describe('Sửa lịch thành qua đêm', () => {
  test('đổi giờ kết thúc sang 01:00 / giờ bắt đầu sau giờ kết thúc / giờ 24:00 → 400 và lịch giữ nguyên', async () => {
    setVenueClock(addDays(D, -1), '10:00');
    const courtId = courts[2].id;
    const res = await book('employeeCn1', { courtId, bookingDate: D, startTime: '21:00', endTime: '22:00', customerName: 'Khách Sửa' });
    expect(res.status).toBe(201);
    const id = res.body.data.id;
    const header = await auth('employeeCn1');
    for (const change of [{ endTime: '01:00' }, { startTime: '22:30' }, { startTime: '23:00', endTime: '01:00' }, { endTime: '24:00' }, { startTime: '22:00', endTime: '23:30' }]) {
      const upd = await api().put(`/api/v1/bookings/${id}`).set('Authorization', header).send(change);
      expect({ change, status: upd.status }).toEqual({ change, status: 400 });
    }
    const [row] = await q('SELECT booking_date AS d, start_time AS s, end_time AS e FROM bookings WHERE id = ?', [id]);
    expect([String(row.s).slice(0, 5), String(row.e).slice(0, 5)]).toEqual(['21:00', '22:00']);
    // Đối chứng: dời sang ngày hôm sau, giữ giờ → được.
    const ok = await api().put(`/api/v1/bookings/${id}`).set('Authorization', header).send({ bookingDate: D1 });
    expect(ok.status).toBe(200);
  });
});

// E6 (kế hoạch 71, đã sửa): `BookingService.checkAvailability` từng không kiểm giờ kết thúc > giờ bắt đầu, nên hai API
// hỏi lịch trống trả "available: true" cho khung qua đêm / khung ngược; route nhân viên còn không kiểm định dạng giờ
// ("25:00" → còn trống, "abc" → 500). Giờ thật, không cần dời đồng hồ: ngày D còn xa phía trước.
describe('Hỏi lịch trống bằng khung qua đêm / khung ngược', () => {
  const publicAsk = (startTime, endTime, courtId = courts[0].id) =>
    api().get(`/api/v1/public/availability?courtId=${courtId}&bookingDate=${D}&startTime=${startTime}&endTime=${endTime}`);
  const staffAsk = async (startTime, endTime, courtId = courts[0].id) =>
    api().get(`/api/v1/bookings/availability?courtId=${courtId}&bookingDate=${D}&startTime=${startTime}&endTime=${endTime}`)
      .set('Authorization', await auth('employeeCn1'));

  test.each([['23:00', '01:00'], ['22:00', '21:00'], ['22:00', '00:00'], ['22:00', '22:00']])(
    'khách / người lạ hỏi %s → %s: "không đặt được" kèm lý do khung giờ',
    async (startTime, endTime) => {
      const res = await publicAsk(startTime, endTime);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ available: false, message: BookingService.UNAVAILABLE.INVALID_TIME_RANGE });
    }
  );

  test.each([['24:00', '01:00'], ['25:00', '26:00'], ['abc', 'xyz']])('khách hỏi giờ sai dạng %s → %s → 400', async (startTime, endTime) => {
    expect((await publicAsk(startTime, endTime)).status).toBe(400);
  });

  test.each([['23:00', '01:00'], ['22:00', '21:00'], ['22:00', '00:00']])(
    'nhân viên hỏi %s → %s: "không đặt được", lý do INVALID_TIME_RANGE',
    async (startTime, endTime) => {
      const res = await staffAsk(startTime, endTime);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ available: false, reason: 'INVALID_TIME_RANGE' });
    }
  );

  test.each([['abc', 'xyz'], ['25:00', '26:00'], ['22:00', '24:00'], ['', '10:00']])(
    'nhân viên hỏi giờ sai dạng %p → %p → 400 (không còn 500, không còn "còn trống")',
    async (startTime, endTime) => {
      const res = await staffAsk(startTime, endTime);
      expect(res.status).toBe(400);
    }
  );

  test('đối chứng: khung hợp lệ 21:00–22:00 trên sân trống vẫn báo còn trống ở cả hai API', async () => {
    const courtId = courts[courts.length - 1].id;
    const pub = await publicAsk('21:00', '22:00', courtId);
    expect(pub.status).toBe(200);
    const staff = await staffAsk('21:00', '22:00', courtId);
    expect(staff.status).toBe(200);
    // Ngày D chọn ngẫu nhiên xa phía trước nên gần như luôn trống; nếu trùng lịch cũ thì lý do phải là đã có người đặt.
    if (!staff.body.data.available) expect(staff.body.data.reason).toBe('ALREADY_BOOKED');
    else expect(pub.body.data.available).toBe(true);
  });
});

describe('Cài đặt giờ mở cửa qua đêm', () => {
  test.each([[{ open: '22:00', close: '02:00' }], [{ open: '05:00', close: '24:00' }], [{ open: '05:00', close: '23:00', peak_start: '22:00', peak_end: '02:00' }]])(
    'operating_hours %j → 400, setting không đổi',
    async (value) => {
      const [before] = await q("SELECT value FROM settings WHERE `key` = 'operating_hours'");
      const res = await api().put('/api/v1/settings').set('Authorization', await auth('admin')).send({ key: 'operating_hours', value });
      expect(res.status).toBe(400);
      const [after] = await q("SELECT value FROM settings WHERE `key` = 'operating_hours'");
      expect(JSON.stringify(after.value)).toBe(JSON.stringify(before.value));
    }
  );
});

describe('"Hôm nay" quanh nửa đêm (giờ chi nhánh, không phải UTC)', () => {
  test('23:30 ngày D: khung 22–23 của D đã qua; 05–06 của D+1 đặt được', async () => {
    setVenueClock(D, '23:30');
    const courtId = courts[3].id;
    const passed = await book('employeeCn1', { courtId, bookingDate: D, startTime: '22:00', endTime: '23:00', customerName: 'Khách Trễ' });
    expect(passed.status).toBe(400);
    const next = await book('employeeCn1', { courtId, bookingDate: D1, startTime: '05:00', endTime: '06:00', customerName: 'Khách Mai' });
    expect(next.status).toBe(201);
  });

  test('00:30 ngày D+1 (UTC vẫn là ngày D): D 22–23 đã qua; D+1 05–06 đặt được; lưới ngày đúng', async () => {
    setVenueClock(D1, '00:30');
    expect(new Date().toISOString().slice(0, 10)).toBe(D); // chứng minh UTC đang ở ngày trước
    const courtId = courts[3].id;
    const passed = await book('employeeCn1', { courtId, bookingDate: D, startTime: '22:00', endTime: '23:00', customerName: 'Khách Trễ' });
    expect(passed.status).toBe(400);
    const ok = await book('employeeCn1', { courtId, bookingDate: D1, startTime: '06:00', endTime: '07:00', customerName: 'Khách Sáng' });
    expect(ok.status).toBe(201);

    const grid = (date) => api().get(`/api/v1/public/availability/day?date=${date}&branchId=1`);
    const states = (res) => res.body.data.courts.flatMap((c) => c.slots.map((s) => s.state));
    const today = await grid(D1);
    expect(today.status).toBe(200);
    expect(states(today)).not.toContain('passed'); // 00:30: chưa khung nào (từ 05:00) kết thúc
    // Ngày D (hôm qua theo giờ VN, nhưng vẫn là "hôm nay" theo UTC) đã qua → 400, không trả lưới.
    const yesterday = await grid(D);
    expect(yesterday.status).toBe(400);
  });

  test('khách: 23:59 ngày D đặt được D+13, không được D+14; 00:01 ngày D+1 thì D+14 được', async () => {
    const customer = await newCustomer();
    const courtId = courts[4 % courts.length].id;
    setVenueClock(D, '23:59');
    expect((await book(customer, { courtId, bookingDate: addDays(D, 13), startTime: '08:00', endTime: '09:00' })).status).toBe(201);
    expect((await book(customer, { courtId, bookingDate: addDays(D, 14), startTime: '08:00', endTime: '09:00' })).status).toBe(400);
    setVenueClock(D1, '00:01');
    expect((await book(customer, { courtId, bookingDate: addDays(D, 14), startTime: '08:00', endTime: '09:00' })).status).toBe(201);
  });
});

describe('Phiên chơi quá nửa đêm', () => {
  const closeAny = async (courtId) => {
    const [s] = await q("SELECT id FROM court_sessions WHERE court_id = ? AND status = 'playing'", [courtId]);
    if (s) await api().post('/api/v1/payments/checkout').set('Authorization', await auth('employeeCn1')).send({ sessionId: s.id, paymentMethod: 'cash' });
  };
  // Tiền sân kỳ vọng tính TAY (không gọi priceCalculator): giờ cao điểm trong [from, to) giờ địa phương, `to` có thể > 24.
  const expectedFee = (court, fromH, toH) => {
    let peakH = 0;
    for (const dayStart of [0, 24]) peakH += Math.max(0, Math.min(toH, dayStart + peak.end) - Math.max(fromH, dayStart + peak.start));
    const raw = peakH * Number(court.peak) + (toH - fromH - peakH) * Number(court.offpeak);
    return Math.round(raw / 1000) * 1000;
  };
  const revenueByDay = async () => {
    const res = await api().get(`/api/v1/reports/revenue?period=daily&from=${D}&to=${D1}`)
      .set('Authorization', await auth('admin')).set('X-Branch-Id', '1');
    expect(res.status).toBe(200);
    const map = {};
    for (const r of res.body.data) map[String(r.date).slice(0, 10)] = Number(r.totalRevenue);
    return map;
  };

  test('mở 22:30 ngày D, thu tiền 00:30 ngày D+1: tính đủ 2 giờ, hoá đơn và doanh thu thuộc ngày D+1', async () => {
    const court = courts[5 % courts.length];
    await closeAny(court.id);
    setVenueClock(D, '22:30');
    const open = await api().post(`/api/v1/courts/${court.id}/open`).set('Authorization', await auth('employeeCn1')).send({ guestName: 'Khách Quá Đêm' });
    expect(open.status).toBe(201);
    const sessionId = open.body.data.session ? open.body.data.session.id : open.body.data.id;

    const before = await revenueByDay();
    setVenueClock(D1, '00:30');
    const header = await auth('employeeCn1');
    const preview = await api().get(`/api/v1/sessions/${sessionId}`).set('Authorization', header);
    const co = await api().post('/api/v1/payments/checkout').set('Authorization', header).send({ sessionId, paymentMethod: 'cash' });
    expect(co.status).toBe(201);
    const fee = expectedFee(court, 22.5, 24.5);
    const [inv] = await q('SELECT court_fee AS courtFee, total_amount AS total FROM invoices WHERE session_id = ?', [sessionId]);
    expect(Number(inv.courtFee)).toBe(fee);
    if (preview.status === 200 && preview.body.data?.courtFee != null) expect(Number(preview.body.data.courtFee)).toBeGreaterThan(0);
    const [sess] = await q('SELECT duration_seconds AS secs FROM court_sessions WHERE id = ?', [sessionId]);
    expect(Math.round(Number(sess.secs) / 60)).toBeGreaterThanOrEqual(120);

    const after = await revenueByDay();
    expect((after[D1] || 0) - (before[D1] || 0)).toBe(Number(inv.total));
    expect(after[D] || 0).toBe(before[D] || 0);
  });

  test('mở 21:30 ngày D (còn 30 phút cao điểm), chuyển sân 23:30, thu 00:30 ngày D+1: tiền = đoạn sân cũ + đoạn sân mới', async () => {
    const a = courts[6 % courts.length];
    const b = courts[7 % courts.length];
    await closeAny(a.id);
    await closeAny(b.id);
    setVenueClock(D, '21:30');
    const open = await api().post(`/api/v1/courts/${a.id}/open`).set('Authorization', await auth('employeeCn1')).send({ guestName: 'Khách Chuyển Sân' });
    expect(open.status).toBe(201);
    const sessionId = open.body.data.session ? open.body.data.session.id : open.body.data.id;
    setVenueClock(D, '23:30');
    const tr = await api().post(`/api/v1/courts/${a.id}/transfer`).set('Authorization', await auth('employeeCn1')).send({ targetCourtId: b.id });
    expect(tr.status).toBeLessThan(300);
    setVenueClock(D1, '00:30');
    const co = await api().post('/api/v1/payments/checkout').set('Authorization', await auth('employeeCn1')).send({ sessionId, paymentMethod: 'cash' });
    expect(co.status).toBe(201);
    // Hai đoạn cộng dồn chưa làm tròn rồi mới làm tròn một lần (priceCalculator) — tính tay theo đúng cách đó.
    const segment = (court, fromH, toH) => {
      let peakH = 0;
      for (const dayStart of [0, 24]) peakH += Math.max(0, Math.min(toH, dayStart + peak.end) - Math.max(fromH, dayStart + peak.start));
      return peakH * Number(court.peak) + (toH - fromH - peakH) * Number(court.offpeak);
    };
    const fee = Math.round((segment(a, 21.5, 23.5) + segment(b, 23.5, 24.5)) / 1000) * 1000;
    const [inv] = await q('SELECT court_fee AS courtFee FROM invoices WHERE session_id = ?', [sessionId]);
    expect(Number(inv.courtFee)).toBe(fee);
  });

  test('nhân viên mở sân lúc 23:30 (sau giờ đóng cửa): ghi lại hành vi hiện tại', async () => {
    const court = courts[8 % courts.length];
    await closeAny(court.id);
    setVenueClock(D, '23:30');
    const open = await api().post(`/api/v1/courts/${court.id}/open`).set('Authorization', await auth('employeeCn1')).send({ guestName: 'Khách Sau Giờ' });
    // Hiện KHÔNG có luật nào cấm quầy mở sân (khách vãng lai) sau giờ đóng cửa — giờ mở cửa chỉ áp cho ĐẶT LỊCH.
    // Test ghi lại hành vi đó; nếu chủ quán quyết định chặn, test này đỏ và phải sửa theo luật mới.
    expect(open.status).toBe(201);
    const sessionId = open.body.data.session ? open.body.data.session.id : open.body.data.id;
    setVenueClock(D1, '00:15');
    const co = await api().post('/api/v1/payments/checkout').set('Authorization', await auth('employeeCn1')).send({ sessionId, paymentMethod: 'cash' });
    expect(co.status).toBe(201);
    const [inv] = await q('SELECT court_fee AS courtFee FROM invoices WHERE session_id = ?', [sessionId]);
    expect(Number(inv.courtFee)).toBe(expectedFee(court, 23.5, 24.25));
  });
});

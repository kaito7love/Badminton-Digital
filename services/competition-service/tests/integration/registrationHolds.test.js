const { createTestContext, STAFF, MANAGER } = require('./helpers');

// Lệ phí đăng ký online + giữ chỗ chờ thanh toán (kế hoạch 59, D1) bằng service thật + MySQL thật. Service không biết tiền:
// khách tự đăng ký giải / buổi CÓ PHÍ → giữ chỗ (tính vào sức chứa, hết hạn); app chính (scope hold:manage) xác nhận khi tiền về
// hoặc nhả. Phủ: phí 0 giữ nguyên hành vi cũ, giải đơn / đôi, buổi giao lưu, sức chứa, hết hạn + đôn người chờ, xác nhận idempotent
// và xác nhận trễ, quyền (khách / nhân viên không gọi được API giữ chỗ), cách ly tenant.
jest.setTimeout(300000);

const TOUR = 'tournament:read tournament:operate tournament:manage';
const SESSION = 'session:read session:operate';
const PUBLIC = 'public:read';
const FEE = 50000;
let ctx;
let manager;
let op;
let core; // app chính: scope hold:manage
let holdsService;

beforeAll(async () => {
  ctx = await createTestContext();
  manager = await ctx.as({ scope: `${MANAGER} ${TOUR} ${SESSION} ${PUBLIC}`, sub: 'bd:user:mgr', org: ['bd:branch:1'] });
  op = await ctx.as({ scope: `${STAFF} ${TOUR} ${SESSION} ${PUBLIC}`, sub: 'bd:user:op', org: ['bd:branch:1'] });
  core = await ctx.as({ scope: 'hold:manage', sub: 'bd:core', org: ['*'] });
  holdsService = ctx.built.modules.hold.service;
});
afterAll(() => ctx.close());

let seq = 0;
const newPlayer = async ({ rating = 3, gender = 'male' } = {}) => {
  seq += 1;
  const ref = `bd:customer:hold${seq}`;
  const displayName = `Nguyễn Văn Giữ${seq}`;
  const id = (await manager.put(`/v1/players/by-ref/${ref}`).send({ displayName })).body.data.id;
  expect((await manager.patch(`/v1/players/${id}`).send({ gender })).status).toBe(200);
  for (const discipline of ['doubles', 'singles']) {
    expect((await manager.post(`/v1/players/${id}/rating-adjustments`).send({ discipline, newRating: rating, reason: 'Dữ liệu test giữ chỗ' })).status).toBe(201);
  }
  return { id, ref, displayName, sub: `bd:user:${ref}` };
};
const SCOPE_CUSTOMER = `rating:self ranking:read match:score ${PUBLIC} entry:self`;
const customer = async (opts) => {
  const p = await newPlayer(opts);
  p.api = await ctx.as({ scope: SCOPE_CUSTOMER, sub: p.sub, org: [], player: p.ref, name: p.displayName });
  return p;
};

const openTournament = async (over = {}) => {
  seq += 1;
  const res = await manager.post('/v1/tournaments').send({
    organizerRef: 'bd:branch:1', name: `Giải có phí ${seq}`, startsOn: '2026-12-05', tier: 'club', discipline: 'singles', genderRule: 'open',
    format: 'round_robin', scoring: '1x21', matchMinutes: 20, entryFee: FEE, ...over
  });
  expect(res.status).toBe(201);
  expect((await manager.post(`/v1/tournaments/${res.body.data.id}/open`).send()).status).toBe(200);
  return res.body.data;
};
const register = (who, tid, body) => who.api.post(`/v1/me/tournaments/${tid}/entries`).send(body || {});
const tDetail = async (who, tid) => (await who.api.get(`/v1/public/tournaments/${tid}`)).body.data;
const staffEntries = async (tid) => (await manager.get(`/v1/tournaments/${tid}/entries`)).body.data.items;
const confirm = (holdId, client = core) => client.post(`/v1/holds/${holdId}/confirm`).send();
const release = (holdId, client = core) => client.post(`/v1/holds/${holdId}/release`).send();
// Làm một giữ chỗ quá hạn rồi chạy đúng tác vụ quét của service.
const expireNow = async (holdId) => {
  await ctx.models.RegistrationHold.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { id: holdId } });
  return holdsService.expireDue();
};
const holdRow = (id) => ctx.models.RegistrationHold.findByPk(id);

describe('phí 0 — hành vi y như trước', () => {
  test('giải miễn phí: tự đăng ký vào danh sách ngay, không có giữ chỗ', async () => {
    const t = await openTournament({ entryFee: 0 });
    const a = await customer();
    const res = await register(a, t.id);
    expect(res.status).toBe(201);
    expect(res.body.data.me.entry.status).toBe('registered');
    expect(res.body.data.myHold).toBeNull();
    expect(res.body.data.entryFee).toBe(0);
    expect(res.body.data.registration).toMatchObject({ registered: 1, held: 0 });
    expect(await ctx.models.RegistrationHold.count({ where: { targetId: t.id } })).toBe(0);
  });

  test('không gửi entryFee khi tạo giải → mặc định 0', async () => {
    seq += 1;
    const res = await manager.post('/v1/tournaments').send({ organizerRef: 'bd:branch:1', name: `Không phí ${seq}`, startsOn: '2026-12-06', tier: 'club', discipline: 'singles', genderRule: 'open', format: 'round_robin', scoring: '1x21' });
    expect(res.status).toBe(201);
    expect(res.body.data.entryFee).toBe(0);
  });
});

describe('giải đơn có phí', () => {
  test('đăng ký → giữ chỗ (chưa có đăng ký thật); gọi lại trả đúng giữ chỗ cũ; xác nhận idempotent', async () => {
    const t = await openTournament({ maxEntries: 4 });
    const a = await customer();
    const res = await register(a, t.id);
    expect(res.status).toBe(201);
    const hold = res.body.data.myHold;
    expect(hold).toMatchObject({ seats: 1, amount: FEE, isOwner: true });
    expect(res.body.data.me).toBeNull();
    expect(res.body.data.registration).toMatchObject({ registered: 0, held: 1, spotsLeft: 3 });
    expect(await staffEntries(t.id)).toHaveLength(0);

    const again = await register(a, t.id);
    expect(again.status).toBe(201);
    expect(again.body.data.myHold.id).toBe(hold.id);
    expect(await ctx.models.RegistrationHold.count({ where: { targetId: t.id } })).toBe(1);

    const first = await confirm(hold.id);
    expect([first.status, first.body.data.outcome]).toEqual([200, 'confirmed']);
    const second = await confirm(hold.id);
    expect([second.status, second.body.data.outcome]).toEqual([200, 'already_confirmed']);
    const entries = await staffEntries(t.id);
    expect(entries).toHaveLength(1);
    const after = await tDetail(a, t.id);
    expect(after.myHold).toBeNull();
    expect(after.me.entry.status).toBe('registered');
    expect(after.registration).toMatchObject({ registered: 1, held: 0, spotsLeft: 3 });
    expect((await ctx.models.TournamentEntry.findOne({ where: { tournamentId: t.id } })).registeredVia).toBe('self');
  });

  test('đã đăng ký thật rồi thì đăng ký lại → 409 ALREADY_REGISTERED (không giữ chỗ thứ hai)', async () => {
    const t = await openTournament();
    const a = await customer();
    const hold = (await register(a, t.id)).body.data.myHold;
    expect((await confirm(hold.id)).status).toBe(200);
    const res = await register(a, t.id);
    expect([res.status, res.body.code]).toEqual([409, 'ALREADY_REGISTERED']);
  });

  test('chỗ giữ tính vào sức chứa: hết chỗ → 409 EVENT_FULL (không vào hàng chờ); nhả / hết hạn trả chỗ', async () => {
    const t = await openTournament({ maxEntries: 2 });
    const [a, b, c] = [await customer(), await customer(), await customer()];
    const ha = (await register(a, t.id)).body.data.myHold;
    const hb = (await register(b, t.id)).body.data.myHold;
    expect((await tDetail(c, t.id)).registration).toMatchObject({ held: 2, spotsLeft: 0 });
    const full = await register(c, t.id);
    expect([full.status, full.body.code]).toEqual([409, 'EVENT_FULL']);

    expect((await release(ha.id)).status).toBe(200);
    expect((await release(ha.id)).status).toBe(200); // idempotent
    const hc = await register(c, t.id);
    expect(hc.status).toBe(201);

    // b hết hạn → chỗ của b trả lại; d vào được.
    expect(await expireNow(hb.id)).toBeGreaterThanOrEqual(1);
    expect((await holdRow(hb.id)).status).toBe('expired');
    const d = await customer();
    expect((await register(d, t.id)).status).toBe(201);
  });

  test('khách tự bấm "rút" khi đang giữ chỗ → giữ chỗ được nhả', async () => {
    const t = await openTournament({ maxEntries: 2 });
    const a = await customer();
    const hold = (await register(a, t.id)).body.data.myHold;
    const res = await a.api.delete(`/v1/me/tournaments/${t.id}/entries`);
    expect(res.status).toBe(200);
    expect(res.body.data.myHold).toBeNull();
    expect((await holdRow(hold.id)).status).toBe('released');
    expect((await tDetail(a, t.id)).registration.held).toBe(0);
  });

  test('nhân viên đăng ký hộ KHÔNG qua giữ chỗ (thu tại quầy) nhưng vẫn bị chỗ đang giữ làm đầy → vào hàng chờ, được đôn khi giữ chỗ hết hạn', async () => {
    const t = await openTournament({ maxEntries: 2 });
    const [a, b, w] = [await customer(), await customer(), await customer()];
    const ha = (await register(a, t.id)).body.data.myHold;
    expect((await register(b, t.id)).status).toBe(201);
    const staff = await op.post(`/v1/tournaments/${t.id}/entries`).send({ playerId: w.id });
    expect(staff.status).toBe(201);
    const entry = (await staffEntries(t.id)).find((e) => e.playerId === w.id);
    expect(entry.status).toBe('waitlisted');
    await expireNow(ha.id);
    expect((await staffEntries(t.id)).find((e) => e.playerId === w.id).status).toBe('registered');
  });

  test('xác nhận SAU hạn: còn chỗ → late_confirmed; chỗ đã có người khác → 409 HOLD_NO_SEAT, không có đăng ký, giữ chỗ chuyển expired', async () => {
    const t = await openTournament({ maxEntries: 2 });
    const [a, b] = [await customer(), await customer()];
    const ha = (await register(a, t.id)).body.data.myHold;
    await expireNow(ha.id);
    const late = await confirm(ha.id);
    expect([late.status, late.body.data.outcome]).toEqual([200, 'late_confirmed']);
    expect(await staffEntries(t.id)).toHaveLength(1);

    const t2 = await openTournament({ maxEntries: 2 });
    const hb = (await register(b, t2.id)).body.data.myHold;
    await expireNow(hb.id);
    for (const p of [await customer(), await customer()]) { // hai người khác lấy mất cả hai chỗ
      expect((await confirm((await register(p, t2.id)).body.data.myHold.id)).status).toBe(200);
    }
    const none = await confirm(hb.id);
    expect([none.status, none.body.code]).toEqual([409, 'HOLD_NO_SEAT']);
    expect((await holdRow(hb.id)).status).toBe('expired');
    expect(await staffEntries(t2.id)).toHaveLength(2);
    const after = await confirm(hb.id); // gọi lại vẫn nhất quán
    expect([after.status, after.body.code]).toEqual([409, 'HOLD_NO_SEAT']);
  });

  test('nhả giữ chỗ đã xác nhận → 409 HOLD_CONFIRMED; xác nhận giữ chỗ đã nhả → 409 HOLD_RELEASED', async () => {
    const t = await openTournament();
    const [a, b] = [await customer(), await customer()];
    const ha = (await register(a, t.id)).body.data.myHold;
    const hb = (await register(b, t.id)).body.data.myHold;
    expect((await confirm(ha.id)).status).toBe(200);
    expect((await release(ha.id)).body.code).toBe('HOLD_CONFIRMED');
    expect((await release(hb.id)).status).toBe(200);
    expect((await confirm(hb.id)).body.code).toBe('HOLD_RELEASED');
  });

  test('giải đã bốc thăm / không còn mở khi xác nhận → 409, giữ chỗ không bị tính là đã xác nhận', async () => {
    const t = await openTournament();
    const a = await customer();
    const ha = (await register(a, t.id)).body.data.myHold;
    expect((await manager.post(`/v1/tournaments/${t.id}/cancel`).send()).status).toBe(200);
    const res = await confirm(ha.id);
    expect([404, 409]).toContain(res.status); // giải huỷ: không còn nhận đăng ký
    expect((await holdRow(ha.id)).status).toBe('held'); // giao dịch quay lại
    expect(await staffEntries(t.id)).toHaveLength(0);
  });

  test('sửa lệ phí giải: chỉ ảnh hưởng giữ chỗ mới; số tiền giữ chỗ cũ không đổi', async () => {
    const t = await openTournament();
    const a = await customer();
    const ha = (await register(a, t.id)).body.data.myHold;
    const cur = await manager.get(`/v1/tournaments/${t.id}`);
    expect((await manager.patch(`/v1/tournaments/${t.id}`).set('If-Match', String(cur.body.data.version)).send({ entryFee: 80000 })).status).toBe(200);
    expect((await holdRow(ha.id)).amount).toBe(FEE);
    const b = await customer();
    expect((await register(b, t.id)).body.data.myHold.amount).toBe(80000);
  });

  test('lệ phí không hợp lệ → 400', async () => {
    for (const entryFee of [-1, 1.5, 'abc', 50000001]) {
      const res = await manager.post('/v1/tournaments').send({ organizerRef: 'bd:branch:1', name: 'Phí sai', startsOn: '2026-12-05', tier: 'club', discipline: 'singles', genderRule: 'open', format: 'round_robin', scoring: '1x21', entryFee });
      expect(res.status).toBe(400);
    }
  });
});

describe('giải đôi cặp cố định có phí', () => {
  test('một giữ chỗ cho cả cặp: 2 chỗ, phí = 2 × entryFee; xác nhận tạo đăng ký cho cả hai', async () => {
    const t = await openTournament({ discipline: 'doubles', pairingMode: 'fixed', maxEntries: 4 });
    const [a, b, c] = [await customer(), await customer(), await customer()];
    const res = await register(a, t.id, { partner: { playerId: b.id } });
    expect(res.status).toBe(201);
    const hold = res.body.data.myHold;
    expect(hold).toMatchObject({ seats: 2, amount: 2 * FEE, isOwner: true });
    expect(res.body.data.registration).toMatchObject({ held: 2, spotsLeft: 2 });

    // Đồng đội cũng thấy giữ chỗ (không phải người trả); không đăng ký thêm cặp khác với người đang bị giữ.
    const asPartner = await tDetail(b, t.id);
    expect(asPartner.myHold).toMatchObject({ id: hold.id, isOwner: false });
    const clash = await register(c, t.id, { partner: { playerId: b.id } });
    expect([clash.status, clash.body.code]).toEqual([409, 'ALREADY_HELD']);
    const reverse = await register(b, t.id, { partner: { playerId: a.id } });
    expect([reverse.status, reverse.body.code]).toEqual([409, 'ALREADY_HELD']);
    expect((await register(a, t.id, { partner: { playerId: b.id } })).body.data.myHold.id).toBe(hold.id);
  });

  test('xác nhận cặp: cả hai thành đã đăng ký; hết chỗ thì cặp thứ hai bị EVENT_FULL', async () => {
    const t = await openTournament({ discipline: 'doubles', pairingMode: 'fixed', maxEntries: 2 });
    const [a, b, c, d] = [await customer(), await customer(), await customer(), await customer()];
    const hold = (await register(a, t.id, { partner: { playerId: b.id } })).body.data.myHold;
    const full = await register(c, t.id, { partner: { playerId: d.id } });
    expect([full.status, full.body.code]).toEqual([409, 'EVENT_FULL']);
    expect((await confirm(hold.id)).status).toBe(200);
    const entries = await staffEntries(t.id);
    expect(entries.map((e) => e.status)).toEqual(['registered', 'registered']);
    expect(await ctx.models.TournamentEntry.count({ where: { tournamentId: t.id, status: 'registered' } })).toBe(2);
  });
});

describe('buổi giao lưu có phí', () => {
  const makeSession = async (over = {}) => {
    seq += 1;
    const res = await op.post('/v1/sessions').send({ organizerRef: 'bd:branch:1', name: `Giao lưu phí ${seq}`, courtRefs: [`hp${seq}a`, `hp${seq}b`], entryFee: FEE, ...over });
    expect(res.status).toBe(201);
    return res.body.data;
  };
  const signUp = (who, sid) => who.api.post(`/v1/me/sessions/${sid}/signup`).send();
  const sDetail = async (who, sid) => (await who.api.get(`/v1/public/sessions/${sid}`)).body.data;

  test('buổi miễn phí: đăng ký vào ngay như cũ', async () => {
    const s = await makeSession({ entryFee: 0 });
    const a = await customer();
    const res = await signUp(a, s.id);
    expect(res.status).toBe(201);
    expect(res.body.data.me.status).toBe('registered');
    expect(res.body.data.myHold).toBeNull();
  });

  test('có phí: giữ chỗ → xác nhận thành đăng ký; chỗ giữ tính vào sức chứa; hết chỗ → EVENT_FULL; nhả / hết hạn trả chỗ', async () => {
    const s = await makeSession({ maxPlayers: 2 });
    const [a, b, c] = [await customer(), await customer(), await customer()];
    const ha = (await signUp(a, s.id)).body.data.myHold;
    expect(ha).toMatchObject({ seats: 1, amount: FEE });
    expect((await signUp(a, s.id)).body.data.myHold.id).toBe(ha.id);
    const hb = (await signUp(b, s.id)).body.data.myHold;
    expect((await sDetail(c, s.id)).signup).toMatchObject({ registered: 0, held: 2, spotsLeft: 0 });
    const full = await signUp(c, s.id);
    expect([full.status, full.body.code]).toEqual([409, 'EVENT_FULL']);

    expect((await confirm(ha.id)).body.data.outcome).toBe('confirmed');
    expect((await confirm(ha.id)).body.data.outcome).toBe('already_confirmed');
    const mine = await sDetail(a, s.id);
    expect(mine.me.status).toBe('registered');
    expect(mine.signup).toMatchObject({ registered: 1, held: 1, spotsLeft: 0 });
    expect(await ctx.models.SessionSignup.count({ where: { sessionId: s.id, status: 'registered' } })).toBe(1);

    await expireNow(hb.id);
    expect((await signUp(c, s.id)).status).toBe(201);
  });

  test('khách huỷ khi đang giữ chỗ → nhả; xác nhận trễ khi hết chỗ → HOLD_NO_SEAT', async () => {
    const s = await makeSession({ maxPlayers: 2 });
    const [a, b, c, d] = [await customer(), await customer(), await customer(), await customer()];
    const ha = (await signUp(a, s.id)).body.data.myHold;
    const res = await a.api.delete(`/v1/me/sessions/${s.id}/signup`);
    expect(res.status).toBe(200);
    expect((await holdRow(ha.id)).status).toBe('released');

    const hb = (await signUp(b, s.id)).body.data.myHold;
    await expireNow(hb.id);
    for (const p of [c, d]) expect((await confirm((await signUp(p, s.id)).body.data.myHold.id)).status).toBe(200);
    const none = await confirm(hb.id);
    expect([none.status, none.body.code]).toEqual([409, 'HOLD_NO_SEAT']);
  });

  test('hàng chờ của buổi: người chờ được đôn khi giữ chỗ hết hạn', async () => {
    const s = await makeSession({ maxPlayers: 2 });
    const [a, b, w] = [await customer(), await customer(), await customer()];
    const ha = (await signUp(a, s.id)).body.data.myHold;
    expect((await confirm((await signUp(b, s.id)).body.data.myHold.id)).status).toBe(200);
    // Nhân viên đăng ký hộ không qua API khách; ép một người vào hàng chờ trực tiếp (như người đăng ký trước khi buổi có phí).
    await ctx.models.SessionSignup.create({ tenantId: ctx.tenant, sessionId: s.id, playerId: w.id, status: 'waitlisted', signedUpByRef: 'bd:user:op', signedUpAt: new Date() });
    await expireNow(ha.id);
    expect((await ctx.models.SessionSignup.findOne({ where: { sessionId: s.id, playerId: w.id } })).status).toBe('registered');
  });
});

describe('quyền và cách ly', () => {
  test('khách, nhân viên, người chưa đăng nhập đều KHÔNG gọi được API giữ chỗ (cần hold:manage)', async () => {
    const t = await openTournament();
    const a = await customer();
    const hold = (await register(a, t.id)).body.data.myHold;
    const anon = await ctx.as({ scope: `ranking:read ${PUBLIC}`, sub: 'anonymous', org: [] });
    for (const client of [a.api, op, manager, anon]) {
      for (const call of [() => client.get(`/v1/holds/${hold.id}`), () => confirm(hold.id, client), () => release(hold.id, client)]) {
        const res = await call();
        expect([res.status, res.body.code]).toEqual([403, 'FORBIDDEN_SCOPE']);
      }
    }
    expect((await holdRow(hold.id)).status).toBe('held');
  });

  test('giữ chỗ của tenant khác → 404 (không xác nhận / nhả / xem được)', async () => {
    const t = await openTournament();
    const a = await customer();
    const hold = (await register(a, t.id)).body.data.myHold;
    const foreign = await ctx.as({ scope: 'hold:manage', sub: 'bd:core', org: ['*'], tenantOverride: 'tenant-khac' });
    for (const call of [() => foreign.get(`/v1/holds/${hold.id}`), () => confirm(hold.id, foreign), () => release(hold.id, foreign)]) {
      expect((await call()).status).toBe(404);
    }
  });

  test('người khác không thấy giữ chỗ của mình trong chi tiết công khai; người chưa đăng nhập không có myHold', async () => {
    const t = await openTournament();
    const [a, b] = [await customer(), await customer()];
    await register(a, t.id);
    expect((await tDetail(b, t.id)).myHold).toBeNull();
    const anon = await ctx.as({ scope: `ranking:read ${PUBLIC}`, sub: 'anonymous', org: [] });
    const res = await anon.get(`/v1/public/tournaments/${t.id}`);
    expect(res.body.data.myHold).toBeUndefined();
    expect(JSON.stringify(res.body.data)).not.toContain(a.id);
  });

  test('xác nhận ghi nhật ký kiểm toán; quét hết hạn ghi nhật ký hệ thống', async () => {
    const t = await openTournament();
    const [a, b] = [await customer(), await customer()];
    const ha = (await register(a, t.id)).body.data.myHold;
    const hb = (await register(b, t.id)).body.data.myHold;
    await confirm(ha.id);
    await expireNow(hb.id);
    const rows = await ctx.models.AuditLog.findAll({ where: { tenantId: ctx.tenant, targetId: t.id } });
    const actions = rows.map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['tournament.entry_held', 'hold.confirmed', 'hold.expired']));
  });
});

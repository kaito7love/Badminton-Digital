// Kế hoạch 68 (S1, S2) — limiter đăng nhập theo tài khoản và limiter đổi mật khẩu, trên app thật + DB thử.
// Tin một proxy để mỗi yêu cầu mang IP riêng qua X-Forwarded-For (giả kẻ dò dùng nhiều IP). Phải đặt TRƯỚC khi nạp
// server.js; Jest nạp lại module cho từng file test nên các file khác không bị ảnh hưởng.
process.env.TRUST_PROXY_HOPS = '1';
const { api, tokenForCurrent, registerCustomer, unique, sequelize } = require('./helpers');

afterAll(async () => { await sequelize.close(); });

const q = (sql, replacements = []) => sequelize.query(sql, { replacements, type: 'SELECT' });
let ipSeq = 0;
const nextIp = () => { ipSeq += 1; return `198.51.100.${ipSeq}`; };
const login = (identifier, password, ip = nextIp()) =>
  api().post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ identifier, password });

describe('S1 — dò mật khẩu một tài khoản từ nhiều IP', () => {
  let victim;
  let bystander;
  beforeAll(async () => {
    victim = await registerCustomer(unique());
    bystander = await registerCustomer(unique());
  });

  test('20 lần sai từ 20 IP → lần 21 bị 429 dù mật khẩu đúng; tài khoản khác không ảnh hưởng; có một dòng audit', async () => {
    const formats = [victim.phone, `${victim.phone.slice(0, 4)} ${victim.phone.slice(4, 7)} ${victim.phone.slice(7)}`, `+84${victim.phone.slice(1)}`];
    for (let i = 0; i < 20; i += 1) {
      const res = await login(formats[i % formats.length], `Sai-Mat-Khau-${i}`);
      expect(res.status).toBe(401);
    }
    const blocked = await login(victim.phone, victim.password);
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe('Quá nhiều lần thử, vui lòng thử lại sau hoặc dùng Quên mật khẩu.');
    expect(blocked.body.data).toBeNull();

    const other = await login(bystander.phone, bystander.password);
    expect(other.status).toBe(200);

    const masked = `${victim.phone.slice(0, 3)}***${victim.phone.slice(-3)}`;
    const rows = await q("SELECT * FROM activity_logs WHERE action = 'auth.account_throttled' ORDER BY id DESC LIMIT 5");
    const mine = rows.filter((r) => JSON.stringify(r.new_values).includes(masked));
    expect(mine).toHaveLength(1);
    expect(mine[0].outcome).toBe('failure');
    expect(JSON.stringify(mine[0])).not.toContain(victim.phone);
    expect(JSON.stringify(mine[0])).not.toContain(victim.password);

    // Bị chặn tiếp vẫn không ghi thêm dòng nào (chống tràn bảng).
    await login(victim.phone, 'Sai-Them-1');
    await login(victim.phone, 'Sai-Them-2');
    const after = (await q("SELECT * FROM activity_logs WHERE action = 'auth.account_throttled' ORDER BY id DESC LIMIT 5"))
      .filter((r) => JSON.stringify(r.new_values).includes(masked));
    expect(after).toHaveLength(1);
  });

  test('đăng nhập đúng không làm tăng bộ đếm: 19 sai + nhiều lần đúng xen kẽ vẫn vào được', async () => {
    const me = await registerCustomer(unique());
    for (let i = 0; i < 19; i += 1) {
      expect((await login(me.phone, `Sai-${i}`)).status).toBe(401);
      if (i % 5 === 0) expect((await login(me.phone, me.password)).status).toBe(200);
    }
    expect((await login(me.phone, me.password)).status).toBe(200);
  });
});

describe('Kế hoạch 70 P1 — bản demo không để limiter theo tài khoản khoá tài khoản demo', () => {
  const saved = process.env.DEMO_MODE;
  afterEach(() => {
    if (saved === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = saved;
  });

  // Email và SĐT là hai bộ đếm khác nhau, nên mỗi kiểu phải vượt 20 lần sai riêng thì test mới có nghĩa.
  test('DEMO_MODE=true: 25 lần sai bằng email rồi 25 lần bằng SĐT của tài khoản demo → vẫn 401, mật khẩu đúng vẫn vào', async () => {
    process.env.DEMO_MODE = 'true';
    for (let i = 0; i < 25; i += 1) {
      expect((await login('Manager.Q3@badminton.com', `Sai-Demo-${i}`)).status).toBe(401);
    }
    expect((await login('manager.q3@badminton.com', 'Manager@123')).status).toBe(200);
    for (let i = 0; i < 25; i += 1) {
      expect((await login(i % 2 ? '0906666666' : '+84906666666', `Sai-Demo-${i}`)).status).toBe(401);
    }
    expect((await login('0906 666 666', 'Manager@123')).status).toBe(200);
  });

  // Admin không nằm trong danh sách demo (mật khẩu admin bản demo là bí mật) nên phải vẫn được limiter bảo vệ. Dùng
  // admin seed sẵn thay vì đăng ký tài khoản mới: limiter đăng ký 5 lần/giờ/IP gần hết sau các test trên và ở S2.
  test('DEMO_MODE=true: admin (không phải tài khoản demo) vẫn bị khoá sau 20 lần sai', async () => {
    process.env.DEMO_MODE = 'true';
    for (let i = 0; i < 20; i += 1) expect((await login('admin@badminton.com', `Sai-${i}`)).status).toBe(401);
    expect((await login('admin@badminton.com', 'Admin@123')).status).toBe(429);
  });

  test('DEMO_MODE tắt: tài khoản demo bị khoá như mọi tài khoản', async () => {
    delete process.env.DEMO_MODE;
    for (let i = 0; i < 20; i += 1) {
      expect((await login('employee.q7@badminton.com', `Sai-${i}`)).status).toBe(401);
    }
    expect((await login('employee.q7@badminton.com', 'Employee@123')).status).toBe(429);
  });
});

describe('S2 — đổi mật khẩu bị giới hạn theo người dùng', () => {
  test('lần thứ 11 trong 15 phút → 429 dù mật khẩu cũ đúng; người dùng khác vẫn đổi được', async () => {
    const a = await registerCustomer(unique());
    const b = await registerCustomer(unique());
    const tokenA = await tokenForCurrent(a);
    const change = (token, oldPassword, newPassword) => api().put('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`).send({ oldPassword, newPassword });

    for (let i = 0; i < 10; i += 1) {
      expect((await change(tokenA, `Sai-Cu-${i}`, 'Mat-Khau-Moi-2026')).status).toBe(400);
    }
    const blocked = await change(tokenA, a.password, 'Mat-Khau-Moi-2026');
    expect(blocked.status).toBe(429);
    // Không đổi được: mật khẩu cũ vẫn đăng nhập được.
    expect((await login(a.phone, a.password)).status).toBe(200);

    const okB = await change(await tokenForCurrent(b), b.password, 'Mat-Khau-Moi-2026');
    expect(okB.status).toBe(200);
  });
});

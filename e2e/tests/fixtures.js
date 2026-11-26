// Fixture dùng chung cho các luồng E2E.
//
// Mỗi "thiết bị" (browser context) mang một IP riêng qua X-Forwarded-For — server E2E chạy TRUST_PROXY_HOPS=1 giống
// bản Render. Không có cái này thì limiter đăng nhập 10 lần/15 phút/IP và đăng ký 5 lần/giờ/IP chặn bộ test giữa chừng
// (cả bộ đăng nhập ~20 lần). Header chỉ gắn cho request /api/ — gắn cho mọi request thì Google Fonts từ chối (CORS).
const { test: base, expect } = require('@playwright/test');

let ipSeq = 0;
const nextIp = () => {
  ipSeq += 1;
  // 198.18.0.0/15 là dải dành cho đo kiểm (RFC 2544), không trùng IP thật nào. Thêm pid để hai lần chạy liền nhau
  // trong 15 phút không dùng lại IP cũ của nhau.
  const n = (process.pid % 200) * 250 + ipSeq;
  return `198.${18 + (Math.floor(n / 62500) % 2)}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;
};

const withOwnIp = async (context) => {
  const ip = nextIp();
  await context.route('**/api/**', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': ip } }));
  return ip;
};

const PASSWORD = 'E2e-Mat-Khau-2026';

const uniquePhone = () => {
  // 09 + 8 chữ số; đủ khác nhau giữa các lần chạy trên cùng một DB.
  const tail = String(Date.now() % 1e7).padStart(7, '0');
  return `09${(ipSeq % 10)}${tail}`;
};

const test = base.extend({
  // Trang mặc định của mỗi test có IP riêng.
  context: async ({ context }, use) => {
    await withOwnIp(context);
    await use(context);
  },
  // Mở thêm một thiết bị (context mới, IP riêng) — dùng khi một luồng cần hai người hoặc hai máy.
  newDevice: async ({ browser }, use, testInfo) => {
    const opened = [];
    await use(async () => {
      const ctx = await browser.newContext(testInfo.project.use);
      await withOwnIp(ctx);
      opened.push(ctx);
      return ctx.newPage();
    });
    await Promise.all(opened.map((c) => c.close()));
  },
  // Đăng ký một khách mới qua API (mỗi luồng một tài khoản riêng để không đụng giới hạn 5 lịch/khách).
  registerCustomer: async ({ playwright, baseURL }, use) => {
    const api = await playwright.request.newContext({ baseURL });
    await use(async (fullName = 'Khách E2E') => {
      const phone = uniquePhone();
      const res = await api.post('/api/v1/auth/register', {
        headers: { 'x-forwarded-for': nextIp() },
        data: { phone, fullName, password: PASSWORD }
      });
      expect(res.status(), await res.text()).toBe(201);
      return { phone, password: PASSWORD, fullName };
    });
    await api.dispose();
  }
});

/** Điền form /login theo nhãn của ô (kế hoạch 71 · E4: nhãn đã gắn với ô nhập) rồi bấm Đăng nhập. */
const submitLoginForm = async (page, identifier, password) => {
  await page.getByLabel('Số điện thoại hoặc Email').fill(identifier);
  await page.getByLabel('Mật khẩu', { exact: false }).fill(password);
  await page.getByRole('button', { name: /^đăng nhập/i }).click();
};

/** Đăng nhập qua đúng form của trang /login. */
const login = async (page, identifier, password) => {
  await page.goto('/login');
  await submitLoginForm(page, identifier, password);
  await expect(page).not.toHaveURL(/\/login/);
};

/** Access token của phiên đang mở trong trang (apiClient lưu ở localStorage). */
const accessToken = (page) => page.evaluate(() => localStorage.getItem('access_token'));

const ACCOUNTS = {
  admin: { id: 'admin@badminton.com', password: 'Admin@123' },
  employee: { id: 'employee@badminton.com', password: 'Employee@123' },
  managerQ3: { id: 'manager.q3@badminton.com', password: 'Manager@123' }
};

module.exports = { test, expect, login, submitLoginForm, accessToken, ACCOUNTS, nextIp };

// Luồng 5: quản lý chi nhánh Quận 3 chỉ thấy và chỉ thao tác được chi nhánh của mình.
const { test, expect, login, accessToken, ACCOUNTS } = require('./fixtures');

test('quản lý chi nhánh không vào được chi nhánh khác', async ({ page }) => {
  const branches = (await (await page.request.get('/api/v1/public/branches')).json()).data;
  const main = branches.find((b) => b.name === 'Chi nhánh chính');
  const mainCourts = (await (await page.request.get(`/api/v1/public/courts?branchId=${main.id}`)).json()).data;
  const mainCourtIds = (Array.isArray(mainCourts) ? mainCourts : mainCourts.courts).map((c) => c.id);

  await login(page, ACCOUNTS.managerQ3.id, ACCOUNTS.managerQ3.password);
  await page.goto('/courts');
  await expect(page.getByRole('heading', { name: 'Sơ đồ quản lý sân thời gian thực' })).toBeVisible();

  // Chỉ 3 sân của Quận 3, không có ô chọn chi nhánh (chỉ admin mới đổi được).
  const courts = page.getByRole('main').getByRole('heading', { level: 3, name: /^Sân / });
  await expect(courts).toHaveCount(3);
  await expect(page.getByRole('option', { name: 'Chi nhánh chính' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Chi nhánh đang xem' })).toHaveCount(0);

  // Trang chỉ dành cho admin: bị đẩy ra.
  await page.goto('/settings');
  await expect(page).not.toHaveURL(/\/settings/);

  // Thử thẳng API bằng chính phiên đăng nhập này.
  const auth = { Authorization: `Bearer ${await accessToken(page)}` };
  const other = await page.request.get('/api/v1/courts', { headers: { ...auth, 'X-Branch-Id': String(main.id) } });
  expect(other.status()).toBe(403);
  const own = await page.request.get('/api/v1/courts', { headers: auth });
  expect(own.status()).toBe(200);
  expect((await own.json()).data).toHaveLength(3);
  const foreignCourt = await page.request.get(`/api/v1/courts/${mainCourtIds[0]}`, { headers: auth });
  expect(foreignCourt.status()).toBe(404);
});

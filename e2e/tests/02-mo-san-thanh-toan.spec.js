// Luồng 2: nhân viên mở một sân trống cho khách vãng lai → gọi 2 chai nước → đóng sân, thu tiền mặt → có hoá đơn và
// phiên hiện trong Lịch sử.
const { test, expect, login, ACCOUNTS } = require('./fixtures');

test('nhân viên mở sân, gọi nước, đóng sân và thu tiền mặt', async ({ page }, testInfo) => {
  const guest = `Nhóm E2E ${testInfo.project.name} ${Date.now() % 100000}`;
  await login(page, ACCOUNTS.employee.id, ACCOUNTS.employee.password);
  await page.goto('/courts');
  await expect(page.getByRole('heading', { name: 'Quản lý sân', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Mở sân', exact: true }).first().click();
  const openTitle = page.getByRole('heading', { name: /^Mở Sân: / });
  const courtName = (await openTitle.textContent()).replace(/^Mở Sân:\s*/, '').trim();
  await page.getByPlaceholder(/Nhập tên khách/).fill(guest);
  await page.getByRole('button', { name: 'Bắt đầu tính giờ' }).click();

  // Thẻ của đúng sân vừa mở: khối nhỏ nhất chứa tên sân và nút gọi đồ.
  const card = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: courtName, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Thêm nước / cầu' }) })
    .last();
  await expect(card).toContainText('Đang chơi');
  await expect(card).toContainText(guest);

  // Kế hoạch 80: hộp gọi đồ chọn nhiều món một lần (nút "+" theo tên món, rồi bộ tăng/giảm số lượng).
  await card.getByRole('button', { name: 'Thêm nước / cầu' }).click();
  const extraBox = page.getByRole('dialog', { name: `Thêm nước / cầu · ${courtName}` });
  await expect(extraBox).toBeVisible();
  await extraBox.getByRole('button', { name: 'Thêm Nước suối Aquafina 500ml' }).click();
  await extraBox.getByRole('button', { name: 'Tăng số lượng' }).click();
  await expect(extraBox).toContainText(/1 món · 20\.000đ/);
  await extraBox.getByRole('button', { name: 'Thêm vào sân' }).click();
  await expect(extraBox).toHaveCount(0);
  await expect(card).toContainText(/Nước suối Aquafina 500ml ×2\s*20\.000đ/);

  await card.getByRole('button', { name: 'Đóng sân & tính tiền' }).click();
  const payBox = page.getByRole('dialog', { name: `Đóng sân & tính tiền · ${courtName}` });
  await expect(payBox).toContainText(/Phụ kiện:\s*20\.000đ/);
  await expect(payBox).toContainText(guest);
  await payBox.getByRole('button', { name: /chốt hoá đơn/ }).click();

  const doneBox = page.getByRole('dialog', { name: `Đã thanh toán ${courtName}` });
  await expect(doneBox).toContainText(/Hoá đơn BD-\d+-\d+/);
  await expect(doneBox).toContainText(/ĐÃ THU:/);
  const invoice = (await doneBox.textContent()).match(/BD-\d+-\d+/)[0];
  await doneBox.getByRole('button', { name: 'Xong' }).click();
  // Sân trở về trống.
  await expect(page.locator('div')
    .filter({ has: page.getByRole('heading', { name: courtName, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Mở sân', exact: true }) })
    .last()).toBeVisible();

  // Phiên vừa đóng có trong Lịch sử, đã thanh toán, đúng tiền phụ kiện.
  await page.goto('/history');
  const row = page.getByRole('row').filter({ hasText: guest });
  await expect(row).toContainText(courtName);
  await expect(row).toContainText('20.000đ');
  await expect(row).toContainText('Đã thanh toán');
  testInfo.annotations.push({ type: 'hoá đơn', description: invoice });
});

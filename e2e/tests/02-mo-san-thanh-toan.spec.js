// Luồng 2: nhân viên mở một sân trống cho khách vãng lai → gọi 2 chai nước → đóng sân, thu tiền mặt → có hoá đơn và
// phiên hiện trong Lịch sử.
const { test, expect, login, ACCOUNTS } = require('./fixtures');

test('nhân viên mở sân, gọi nước, đóng sân và thu tiền mặt', async ({ page }, testInfo) => {
  const guest = `Nhóm E2E ${testInfo.project.name} ${Date.now() % 100000}`;
  await login(page, ACCOUNTS.employee.id, ACCOUNTS.employee.password);
  await page.goto('/courts');
  await expect(page.getByRole('heading', { name: 'Sơ đồ quản lý sân thời gian thực' })).toBeVisible();

  await page.getByRole('button', { name: /Mở Sân Ngay/ }).first().click();
  const openTitle = page.getByRole('heading', { name: /^Mở Sân: / });
  const courtName = (await openTitle.textContent()).replace(/^Mở Sân:\s*/, '').trim();
  await page.getByPlaceholder(/Nhập tên khách/).fill(guest);
  await page.getByRole('button', { name: /Bắt Đầu Tính Giờ/ }).click();

  // Thẻ của đúng sân vừa mở: khối nhỏ nhất chứa tên sân và nút gọi đồ.
  const card = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: courtName, exact: true }) })
    .filter({ has: page.getByRole('button', { name: /Thêm Nước\/Cầu/ }) })
    .last();
  await expect(card).toContainText('Đang chơi');
  await expect(card).toContainText(guest);

  await card.getByRole('button', { name: /Thêm Nước\/Cầu/ }).click();
  await expect(page.getByRole('heading', { name: 'Thêm Nước / Phụ Kiện' })).toBeVisible();
  await page.getByRole('button', { name: /Nước suối Aquafina 500ml/ }).click();
  await page.getByRole('button', { name: '+', exact: true }).click();
  await page.getByRole('button', { name: /Thêm Món/ }).click();
  await expect(card).toContainText(/Nước suối Aquafina 500ml x2\s*20\.000đ/);

  await card.getByRole('button', { name: /Đóng Sân & Tính Tiền/ }).click();
  // Hộp thanh toán không có role="dialog": lấy khối nhỏ nhất chứa tiêu đề và nút xác nhận.
  const payBox = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: `Thanh Toán & Đóng ${courtName}` }) })
    .filter({ has: page.getByRole('button', { name: /Xác Nhận Thanh Toán/ }) })
    .last();
  await expect(payBox).toContainText(/Phụ kiện:\s*20\.000đ/);
  await expect(payBox).toContainText(guest);
  await payBox.getByRole('button', { name: /Xác Nhận Thanh Toán/ }).click();

  const doneBox = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: `Đã thanh toán ${courtName}` }) })
    .filter({ has: page.getByRole('button', { name: 'Xong' }) })
    .last();
  await expect(doneBox).toContainText(/Hoá đơn BD-\d+-\d+/);
  await expect(doneBox).toContainText(/ĐÃ THU:/);
  const invoice = (await doneBox.textContent()).match(/BD-\d+-\d+/)[0];
  await doneBox.getByRole('button', { name: 'Xong' }).click();
  // Sân trở về trống.
  await expect(page.locator('div')
    .filter({ has: page.getByRole('heading', { name: courtName, exact: true }) })
    .filter({ has: page.getByRole('button', { name: /Mở Sân Ngay/ }) })
    .last()).toBeVisible();

  // Phiên vừa đóng có trong Lịch sử, đã thanh toán, đúng tiền phụ kiện.
  await page.goto('/history');
  const row = page.getByRole('row').filter({ hasText: guest });
  await expect(row).toContainText(courtName);
  await expect(row).toContainText('20.000₫');
  await expect(row).toContainText('Đã thanh toán');
  testInfo.annotations.push({ type: 'hoá đơn', description: invoice });
});

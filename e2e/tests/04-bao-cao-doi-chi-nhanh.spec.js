// Luồng 4: admin xem báo cáo, đổi chi nhánh đang xem → số liệu tải lại theo chi nhánh mới (header X-Branch-Id).
const { test, expect, login, ACCOUNTS } = require('./fixtures');

// Trên điện thoại (< 768 px) khung quản trị ẩn ô chọn chi nhánh (`hidden md:flex` trong layouts/SidebarLayout.jsx) và
// ngăn "Thêm" ở thanh dưới cũng không có nó — admin dùng điện thoại không đổi được chi nhánh. Lỗi thật, phát hiện khi
// viết bộ E2E này (báo cáo 70 P2, mục E1), CHƯA sửa. `test.fail` giữ luồng điện thoại chạy: hôm nay nó "đỏ như dự kiến";
// ngày lỗi được sửa nó sẽ báo "đáng lẽ phải đỏ" — khi đó xoá dòng này.
test.fail(({ isMobile }) => isMobile, 'Điện thoại chưa có ô đổi chi nhánh cho admin (báo cáo 70 P2, E1)');

/** Ô chọn chi nhánh: đầu khung quản trị (laptop) hoặc trong ngăn "Thêm" (điện thoại). */
const branchSwitcher = async (page, isMobile) => {
  if (isMobile) {
    await page.getByRole('button', { name: /Thêm/ }).last().click();
    await expect(page.getByRole('heading', { name: 'Menu', level: 2 })).toBeVisible();
  }
  return page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'Chi nhánh Quận 3' }) });
};

test('admin xem báo cáo và đổi chi nhánh', async ({ page, isMobile }) => {
  const branches = (await (await page.request.get('/api/v1/public/branches')).json()).data;
  const main = branches.find((b) => b.name === 'Chi nhánh chính');
  const q3 = branches.find((b) => b.name === 'Chi nhánh Quận 3');

  await login(page, ACCOUNTS.admin.id, ACCOUNTS.admin.password);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Báo cáo & Thống kê doanh thu' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Tổng doanh thu');

  await expect(page.getByRole('main')).toContainText(/\/4 sân đang khai thác/);
  const switcher = await branchSwitcher(page, isMobile);
  await expect(switcher).toHaveValue(String(main.id));

  const reload = page.waitForResponse((r) => r.url().includes('/api/v1/reports/dashboard')
    && r.request().headers()['x-branch-id'] === String(q3.id));
  await switcher.selectOption({ label: 'Chi nhánh Quận 3' });
  const res = await reload;
  expect(res.status()).toBe(200);
  const q3Data = (await res.json()).data;
  // Chi nhánh Quận 3 có 3 sân trong dữ liệu mẫu — số trên trang phải là của chi nhánh mới.
  expect(q3Data.operatingCourts).toBe(3);
  await expect(page.getByRole('main')).toContainText(`/${q3Data.operatingCourts} sân đang khai thác`);

  // Lựa chọn được nhớ: tải lại trang vẫn ở Quận 3.
  await page.reload();
  await expect(page.getByRole('main')).toContainText('/3 sân đang khai thác');
  const again = await branchSwitcher(page, isMobile);
  await expect(again).toHaveValue(String(q3.id));

  // Đổi về chi nhánh chính cho các luồng sau.
  await again.selectOption({ label: 'Chi nhánh chính' });
  await expect(page.getByRole('main')).toContainText('/4 sân đang khai thác');
});

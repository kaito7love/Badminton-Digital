// Luồng 4: admin xem báo cáo, đổi chi nhánh đang xem → số liệu tải lại theo chi nhánh mới (header X-Branch-Id).
const { test, expect, login, ACCOUNTS } = require('./fixtures');

// Kế hoạch 80: ô "Sân đang tính giờ (lúc này)" hiện "<đang chơi>/<số sân đang khai thác>" ở dòng ngay dưới nhãn.
const expectOperatingCourts = (page, n) => expect(
  page.getByRole('main').getByText('Sân đang tính giờ (lúc này)', { exact: true }).locator('xpath=following-sibling::p[1]')
).toHaveText(new RegExp(`^\\d+/${n}$`));

/**
 * Ô chọn chi nhánh đang xem: đầu khung quản trị (laptop) hoặc thanh luôn hiện trên cùng (điện thoại, kế hoạch 71 · E1).
 * Cùng một tên truy cập ở cả hai cỡ màn hình; ô của cỡ còn lại bị ẩn nên không lọt vào getByRole.
 */
const branchSwitcher = async (page, isMobile) => {
  const select = page.getByRole('combobox', { name: 'Chi nhánh đang xem' });
  await expect(select).toBeVisible();
  if (isMobile) {
    // Thanh nằm ngoài vùng cuộn: cuộn trang xuống cuối vẫn thấy, không cần mở ngăn "Thêm".
    await page.getByRole('main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(select).toBeInViewport();
  }
  return select;
};

test('admin xem báo cáo và đổi chi nhánh', async ({ page, isMobile }) => {
  const branches = (await (await page.request.get('/api/v1/public/branches')).json()).data;
  const main = branches.find((b) => b.name === 'Chi nhánh chính');
  const q3 = branches.find((b) => b.name === 'Chi nhánh Quận 3');

  await login(page, ACCOUNTS.admin.id, ACCOUNTS.admin.password);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Báo cáo doanh thu', level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Tổng doanh thu');

  await expectOperatingCourts(page, 4);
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
  await expectOperatingCourts(page, q3Data.operatingCourts);

  // Lựa chọn được nhớ: tải lại trang vẫn ở Quận 3.
  await page.reload();
  await expectOperatingCourts(page, 3);
  const again = await branchSwitcher(page, isMobile);
  await expect(again).toHaveValue(String(q3.id));

  // Đổi về chi nhánh chính cho các luồng sau.
  await again.selectOption({ label: 'Chi nhánh chính' });
  await expectOperatingCourts(page, 4);
});

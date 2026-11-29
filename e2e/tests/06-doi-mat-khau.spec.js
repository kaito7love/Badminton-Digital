// Luồng 6: khách đăng nhập trên hai thiết bị, đổi mật khẩu ở thiết bị A → thiết bị B bị đăng xuất, A vẫn dùng tiếp.
const { test, expect, login, submitLoginForm } = require('./fixtures');

test('đổi mật khẩu thì thiết bị khác bị đăng xuất', async ({ page, registerCustomer, newDevice }) => {
  const customer = await registerCustomer('Khách Đổi Mật Khẩu E2E');
  const newPassword = 'E2e-Mat-Khau-Moi-2026';

  const deviceB = await newDevice();
  await login(deviceB, customer.phone, customer.password);
  await deviceB.goto('/my-bookings');
  await expect(deviceB).toHaveURL(/\/my-bookings/);

  await login(page, customer.phone, customer.password);
  await page.goto('/account');
  const devices = page.getByRole('region', { name: 'Thiết bị đăng nhập' });
  await expect(devices).toContainText('Thiết bị này');
  // Nút đăng xuất từng thiết bị khác ("Đăng xuất Chrome · Windows"); không tính nút "Đăng xuất N thiết bị khác".
  // Có ít nhất thiết bị B (lúc đăng ký qua API cũng mở một phiên).
  const otherDevices = devices.getByRole('button', { name: /^Đăng xuất (?!\d)/ });
  await expect(otherDevices.first()).toBeVisible();
  expect(await otherDevices.count()).toBeGreaterThanOrEqual(1);

  await page.getByRole('textbox', { name: 'Mật khẩu hiện tại' }).fill(customer.password);
  await page.getByRole('textbox', { name: 'Mật khẩu mới', exact: true }).fill(newPassword);
  await page.getByRole('textbox', { name: 'Nhập lại mật khẩu mới' }).fill(newPassword);
  await page.getByRole('button', { name: 'Cập nhật mật khẩu' }).click();

  await expect(page.getByText('Đã đổi mật khẩu.')).toBeVisible();

  // Danh sách thiết bị tự làm mới ngay sau khi đổi mật khẩu, không cần tải lại trang (kế hoạch 71 · E2):
  // chỉ còn chính thiết bị A, và không còn nút "Đăng xuất N thiết bị khác".
  await expect(devices).toContainText('Thiết bị này');
  await expect(otherDevices).toHaveCount(0);
  await expect(devices.getByRole('button', { name: /^Đăng xuất \d+ thiết bị khác/ })).toHaveCount(0);

  // A vẫn đăng nhập sau khi tải lại, danh sách vẫn chỉ còn A.
  await page.reload();
  await expect(page).toHaveURL(/\/account/);
  await expect(devices).toContainText('Thiết bị này');
  await expect(otherDevices).toHaveCount(0);

  // Thiết bị B: lần gọi API kế tiếp bị từ chối → về trang đăng nhập.
  await deviceB.reload();
  await expect(deviceB).toHaveURL(/\/login/);

  // Mật khẩu cũ không còn dùng được, mật khẩu mới thì được.
  const deviceC = await newDevice();
  await deviceC.goto('/login');
  await submitLoginForm(deviceC, customer.phone, customer.password);
  await expect(deviceC).toHaveURL(/\/login/);
  await login(deviceC, customer.phone, newPassword);
});

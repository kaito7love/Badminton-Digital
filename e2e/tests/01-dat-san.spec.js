// Luồng 1: khách chưa đăng nhập chọn giờ ở /dat-san → đăng nhập giữa chừng → quay lại đúng lựa chọn → đặt → thấy ở
// /my-bookings.
const { test, expect, submitLoginForm } = require('./fixtures');

test('khách chọn giờ, đăng nhập giữa chừng rồi đặt sân thành công', async ({ page, registerCustomer }) => {
  const customer = await registerCustomer('Khách Đặt Sân E2E');

  await page.goto('/dat-san');
  await expect(page.getByRole('heading', { name: 'ĐẶT SÂN', level: 1 })).toBeVisible();

  // Ngày mai: không phụ thuộc giờ đang chạy test (hôm nay có thể đã hết giờ).
  const days = page.getByRole('group', { name: 'Chọn ngày' }).getByRole('button');
  const tomorrow = days.nth(1);
  const dayLabel = (await tomorrow.getAttribute('aria-label')).split(',')[0]; // "T6 27/11"
  await tomorrow.click();
  await expect(tomorrow).toHaveAttribute('aria-pressed', 'true');

  // Ô trống đầu tiên trong lưới (laptop: lưới sân × giờ; điện thoại: một sân một lúc).
  // Đợi lưới của ngày mai thay cho lưới hôm nay: ngày mai không có ô "đã qua".
  const board = page.getByRole('region', { name: 'Lịch sân theo giờ' });
  await expect(board.getByRole('button', { name: /, đã qua/ })).toHaveCount(0);
  await board.getByRole('button', { name: /, \d{2}:00, trống/ }).first().click();
  // Đọc giờ từ chính ô đang chọn: "Sân số 1 (Thường), 05:00, đang chọn".
  const picked = board.getByRole('button', { name: /, đang chọn/ });
  await expect(picked).toHaveCount(1);
  const [, start] = (await picked.getAttribute('aria-label')).match(/, (\d{2}):00, đang chọn/);
  const end = String(Number(start) + 1).padStart(2, '0');

  await page.getByRole('button', { name: 'Đăng nhập để đặt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận đặt sân' });
  await expect(dialog).toContainText(dayLabel);
  await expect(dialog).toContainText(`${start}:00–${end}:00`);
  await dialog.getByRole('button', { name: 'Đăng nhập để đặt sân' }).click();

  await expect(page).toHaveURL(/\/login/);
  await submitLoginForm(page, customer.phone, customer.password); // điền ngay trang được chuyển tới, giữ nguyên `from`

  // Quay lại /dat-san, lựa chọn được khôi phục và hộp xác nhận tự mở lại.
  await expect(page).toHaveURL(/\/dat-san/);
  await expect(dialog).toContainText('Lựa chọn của bạn được giữ nguyên');
  await expect(dialog).toContainText(`${start}:00–${end}:00`);
  await expect(dialog).toContainText(customer.phone);
  await dialog.getByRole('button', { name: 'Xác nhận đặt sân' }).click();

  await expect(page).toHaveURL(/\/my-bookings/);
  const main = page.getByRole('main');
  await expect(main).toContainText(`${start}:00`);
  await expect(main).toContainText(/Chờ xác nhận/i);
});

// Luồng 3: khách đặt hàng online (tiền mặt tại quầy) → nhân viên thấy thông báo và đơn đang mở → chốt đơn tại quầy →
// cả hai phía thấy đơn đã thanh toán.
//
// Bước "chốt đơn" đi qua API `POST /sales-orders/:id/checkout` bằng phiên đăng nhập của nhân viên: giao diện nhân viên
// CHƯA có nút cho việc này (docs/04-workflows/WF-Employee.md §11 ghi đúng như vậy). Mọi bước khác đi qua giao diện.
const { test, expect, login, accessToken, ACCOUNTS } = require('./fixtures');

test('khách đặt hàng online, nhân viên chốt đơn tại quầy', async ({ page, registerCustomer, newDevice }) => {
  const customer = await registerCustomer('Khách Mua Hàng E2E');
  await login(page, customer.phone, customer.password);

  await page.goto('/shop');
  await page.getByRole('link', { name: /Băng Cổ Tay Thể Thao/ }).click();
  await expect(page.getByRole('heading', { name: 'Băng Cổ Tay Thể Thao', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /Thêm vào giỏ/ }).click();
  await expect(page.getByRole('link', { name: /Giỏ hàng, 1 sản phẩm/ }).first()).toBeAttached();

  await page.goto('/cart');
  await expect(page.getByRole('main')).toContainText('Băng Cổ Tay Thể Thao');
  await page.getByRole('button', { name: /Đặt hàng/ }).click();

  await expect(page.getByRole('heading', { name: 'XÁC NHẬN ĐƠN HÀNG' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Tiền mặt tại quầy/ })).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Số điện thoại *' })).toHaveValue(customer.phone);
  await page.getByRole('complementary').getByRole('button', { name: /Đặt hàng/ }).click();

  await expect(page).toHaveURL(/\/orders\/\d+/);
  const orderId = page.url().match(/\/orders\/(\d+)/)[1];
  const main = page.getByRole('main');
  await expect(main).toContainText('Đặt hàng thành công');
  await expect(main).toContainText('Chờ nhận hàng');

  // Phía quầy: thiết bị khác, tài khoản nhân viên.
  const staff = await newDevice();
  await login(staff, ACCOUNTS.employee.id, ACCOUNTS.employee.password);
  await staff.goto('/inbox');
  await expect(staff.getByRole('link', { name: new RegExp(`Đơn #${orderId} vừa được đặt`) })).toBeVisible();

  await staff.goto('/history');
  await staff.getByRole('button', { name: /Bán Lẻ/ }).click();
  const openRow = staff.getByRole('row').filter({ hasText: `#${orderId}` }).filter({ hasText: customer.phone });
  await expect(openRow).toContainText('Đang mở');

  // Khách tới quầy trả tiền mặt → nhân viên chốt đơn (chưa có nút trên giao diện, xem đầu file).
  const res = await staff.request.post(`/api/v1/sales-orders/${orderId}/checkout`, {
    headers: { Authorization: `Bearer ${await accessToken(staff)}` },
    data: { paymentMethod: 'cash' }
  });
  expect(res.status(), await res.text()).toBe(201);
  expect((await res.json()).data.paymentStatus).toBe('paid');

  await staff.reload();
  await staff.getByRole('button', { name: /Bán Lẻ/ }).click();
  const paidRow = staff.getByRole('row').filter({ hasText: customer.phone }).filter({ hasText: 'Băng Cổ Tay Thể Thao' });
  await expect(paidRow).toContainText('Đã thanh toán');
  await expect(paidRow).toContainText('35.000₫');

  // Phía khách: tải lại đơn, không còn "Chờ nhận hàng".
  await page.reload();
  await expect(main).not.toContainText('Chờ nhận hàng');
  await expect(main).toContainText('Hoàn thành');
  await expect(main).toContainText('Đơn đã thanh toán.');
  await expect(main).toContainText(/Số hoá đơn\s*BD-\d+-\d+/);
});

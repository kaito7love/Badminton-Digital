// Luồng 3: khách đặt hàng online (tiền mặt tại quầy) → nhân viên bấm thông báo, tới tab "Đơn online" ở /retail →
// thu tiền → cả hai phía thấy đơn đã thanh toán. Rồi khách đặt đơn thứ hai, quầy huỷ (có lý do) → khách được báo,
// đơn hiện "Đã huỷ". Mọi bước đi qua giao diện (kế hoạch 71 · E3 thay cho lời gọi API trước đây).
const { test, expect, login, ACCOUNTS } = require('./fixtures');

/** Khách đặt 1 "Băng Cổ Tay Thể Thao", trả tiền mặt tại quầy, qua đúng giỏ → trang xác nhận. Trả về số đơn. */
const placeCashOrder = async (page, customer) => {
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
  await expect(page.getByRole('main')).toContainText('Đặt hàng thành công');
  await expect(page.getByRole('main')).toContainText('Chờ nhận hàng');
  return page.url().match(/\/orders\/(\d+)/)[1];
};

test('khách đặt hàng online, nhân viên chốt đơn tại quầy', async ({ page, registerCustomer, newDevice }) => {
  const customer = await registerCustomer('Khách Mua Hàng E2E');
  await login(page, customer.phone, customer.password);
  const orderId = await placeCashOrder(page, customer);
  const main = page.getByRole('main');

  // Phía quầy: thiết bị khác, tài khoản nhân viên. Bấm thông báo → mở thẳng tab "Đơn online".
  const staff = await newDevice();
  await login(staff, ACCOUNTS.employee.id, ACCOUNTS.employee.password);
  await staff.goto('/inbox');
  await staff.getByRole('link', { name: new RegExp(`Đơn #${orderId} vừa được đặt`) }).click();
  await expect(staff).toHaveURL(/\/retail\?tab=online/);
  await expect(staff.getByRole('heading', { name: 'Đơn online chờ ở quầy' })).toBeVisible();

  const card = staff.getByRole('article', { name: `Đơn #${orderId}` });
  await expect(card).toContainText(customer.phone);
  await expect(card).toContainText('Băng Cổ Tay Thể Thao');
  await expect(card).toContainText('Tiền mặt tại quầy');
  await expect(card).toContainText('Tổng 35.000đ');

  // Khách tới quầy trả tiền mặt → nhân viên thu tiền.
  await card.getByRole('button', { name: 'Khách đã nhận – thu tiền' }).click();
  const confirm = staff.getByRole('dialog', { name: 'Thu tiền mặt' });
  await expect(confirm).toContainText(`Đơn #${orderId}`);
  await confirm.getByRole('button', { name: 'Đã thu 35.000đ' }).click();
  await expect(staff.getByText(/Đã thu 35\.000đ — hoá đơn BD-\d+-\d+/)).toBeVisible();
  await expect(card).toHaveCount(0);

  // Lịch sử › Bán lẻ ghi đơn đã thanh toán.
  await staff.goto('/history');
  await staff.getByRole('button', { name: /^Bán lẻ/ }).click();
  // Đơn đã trả thì cột đầu hiện số hoá đơn thay cho #id — lọc theo SĐT + tên hàng (khách này mới có một đơn).
  const paidRow = staff.getByRole('row').filter({ hasText: customer.phone }).filter({ hasText: 'Băng Cổ Tay Thể Thao' });
  await expect(paidRow).toContainText('Đã thanh toán');
  await expect(paidRow).toContainText('35.000đ');

  // Phía khách: tải lại đơn, không còn "Chờ nhận hàng".
  await page.reload();
  await expect(main).not.toContainText('Chờ nhận hàng');
  await expect(main).toContainText('Hoàn thành');
  await expect(main).toContainText('Đơn đã thanh toán.');
  await expect(main).toContainText(/Số hoá đơn\s*BD-\d+-\d+/);

  // Đơn thứ hai: khách không tới lấy → quầy huỷ, bắt buộc ghi lý do.
  const secondId = await placeCashOrder(page, customer);
  await staff.goto('/retail?tab=online');
  const second = staff.getByRole('article', { name: `Đơn #${secondId}` });
  await second.getByRole('button', { name: 'Huỷ đơn' }).click();
  const reason = second.getByLabel(/Lý do huỷ/);
  const submit = second.getByRole('button', { name: 'Xác nhận huỷ đơn' });
  await expect(submit).toBeDisabled();
  await reason.fill('Khách gọi báo không lấy nữa');
  await submit.click();
  await expect(staff.getByText(`Đã huỷ đơn #${secondId}, hàng đã trả về kho.`)).toBeVisible();
  await expect(second).toHaveCount(0);

  // Khách: có thông báo (không kèm lý do), đơn hiện "Đã huỷ".
  await page.goto('/notifications');
  const note = page.getByRole('main').getByRole('link').filter({ hasText: `Đơn #${secondId}` });
  await expect(note).toContainText('Cửa hàng đã huỷ đơn hàng');
  await expect(note).not.toContainText('không lấy nữa');
  await note.click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.goto(`/orders/${secondId}`);
  await expect(main).toContainText('Đã huỷ');
});

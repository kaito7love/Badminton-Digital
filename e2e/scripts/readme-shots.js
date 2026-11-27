// Kế hoạch 72: chụp ảnh và GIF cho README từ app chạy giống bản Render, trên DB demo vừa seed.
//
// Chuẩn bị (xem e2e/README.md, mục "Ảnh README"):
//   1. DB mới: migrate + seed (app chính) và migrate + seed:demo (dịch vụ thi đấu), server chạy ở README_BASE_URL.
//   2. node scripts/readme-demo-data.js   (lịch đặt + sân đang chơi, qua API)
//   3. node scripts/readme-shots.js [tên ảnh...]   (không truyền tên = chụp tất cả)
//
// Ảnh ghi vào docs/readme/. Mật khẩu dưới đây là của dữ liệu seed demo (đã công khai trong seeder); admin dùng
// README_ADMIN_PASSWORD, mặc định là mật khẩu seed khi chạy trên máy.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { PNG } = require('pngjs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');

const BASE = process.env.README_BASE_URL || 'http://127.0.0.1:5180';
const OUT = path.resolve(__dirname, '..', '..', 'docs', 'readme');
const ACC = {
  admin: ['admin@badminton.com', process.env.README_ADMIN_PASSWORD || 'Admin@123'],
  employee: ['employee@badminton.com', 'Employee@123'],
  customer: ['0903333333', 'Customer@123']
};
const LAPTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const JPEG = { type: 'jpeg', quality: 78 };

let ipSeq = 0;
async function newPage(browser, device) {
  const context = await browser.newContext({
    ...device, baseURL: BASE, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', colorScheme: 'dark'
  });
  // Mỗi trang một IP riêng (server tin 1 proxy), để limiter đăng nhập theo IP không chặn giữa chừng.
  ipSeq += 1;
  const ip = `198.19.${(process.pid % 200) + 1}.${ipSeq}`;
  await context.route('**/api/**', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': ip } }));
  return context.newPage();
}

async function login(page, [identifier, password]) {
  await page.goto('/login');
  await page.getByLabel('Số điện thoại hoặc Email').fill(identifier);
  await page.getByLabel('Mật khẩu', { exact: false }).fill(password);
  await page.getByRole('button', { name: /^đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Không để con trỏ nhấp nháy hay hiệu ứng chuyển cảnh lọt vào ảnh. */
async function settle(page, ms = 800) {
  await page.addStyleTag({ content: '*{caret-color:transparent!important}' }).catch(() => {});
  // SSE giữ kết nối mở nên networkidle có thể không bao giờ tới: chờ tối đa 3 giây.
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

/** /dat-san: chọn ngày mai, đợi lưới của ngày đó (không còn ô "đã qua"). */
async function openTomorrow(page) {
  await page.goto('/dat-san');
  const tomorrow = page.getByRole('group', { name: 'Chọn ngày' }).getByRole('button').nth(1);
  await tomorrow.click();
  const board = page.getByRole('region', { name: 'Lịch sân theo giờ' });
  await board.getByRole('button', { name: /, trống/ }).first().waitFor();
  await page.waitForFunction(() => !document.querySelector('[aria-label*=", đã qua"]'));
  return board;
}

/** Một ô trống buổi tối nếu có (cho thấy giá cao điểm), không thì ô trống đầu tiên. */
async function pickFreeCell(board) {
  const evening = board.getByRole('button', { name: /, 1[89]:00, trống/ });
  const cell = (await evening.count()) ? evening.first() : board.getByRole('button', { name: /, trống/ }).first();
  await cell.click();
}

const shots = {
  // 1a. Lưới giờ trong ngày (laptop) và 1b. sơ đồ mặt bằng ngay dưới, cắt thành hai ảnh để lưới ảnh README đều nhau.
  // Khung nhìn cao 2400 px để thanh tóm tắt (cố định ở đáy khung nhìn) nằm dưới vùng cắt, không che nội dung.
  // Không chọn ô nào: cảnh chọn giờ đã có trong ảnh điện thoại và GIF.
  async 'dat-san'(browser) {
    const page = await newPage(browser, { viewport: { width: 1440, height: 2400 } });
    const board = await openTomorrow(page);
    const plan = page.locator('section[aria-labelledby="dat-san-plan-title"]');
    await plan.waitFor();
    await settle(page);
    // Từ nhãn "Đặt sân" trên tiêu đề tới hết khung lưới (dòng gợi ý ngay dưới bị cắt dở thì bỏ hẳn).
    const top = (await page.getByRole('heading', { name: 'ĐẶT SÂN', level: 1 }).boundingBox()).y - 64;
    const gridBox = await board.boundingBox();
    await page.screenshot({
      ...JPEG, path: path.join(OUT, 'dat-san.jpg'),
      clip: { x: 0, y: top, width: 1440, height: gridBox.y + gridBox.height + 16 - top }
    });
    const planBox = await plan.boundingBox();
    await page.screenshot({
      ...JPEG, path: path.join(OUT, 'so-do.jpg'),
      clip: { x: 0, y: planBox.y - 24, width: 1440, height: planBox.height + 40 }
    });
  },

  // 2. Nhân viên: sơ đồ sân thời gian thực — sân đang chơi có giờ chạy, đồ đã gọi, nút đóng sân & tính tiền.
  async 'quay-san'(browser) {
    const page = await newPage(browser, { viewport: { width: 1440, height: 1000 } });
    await login(page, ACC.employee);
    await page.goto('/courts');
    await page.getByRole('heading', { name: 'Sơ đồ quản lý sân thời gian thực' }).waitFor();
    await page.getByRole('button', { name: /Đóng Sân & Tính Tiền/ }).first().waitFor();
    await settle(page, 1200);
    await page.screenshot({ ...JPEG, path: path.join(OUT, 'quay-san.jpg') });
  },

  // 3. Admin: báo cáo doanh thu có biểu đồ.
  async 'bao-cao'(browser) {
    const page = await newPage(browser, { viewport: { width: 1440, height: 1150 } });
    await login(page, ACC.admin);
    await page.goto('/reports');
    await page.locator('.recharts-surface').first().waitFor();
    await settle(page, 1500);
    await page.screenshot({ ...JPEG, path: path.join(OUT, 'bao-cao.jpg') });
  },

  // 4. Khu thi đấu công khai (không đăng nhập): buổi giao lưu đang diễn ra với tỉ số trực tiếp.
  async 'thi-dau'(browser) {
    const page = await newPage(browser, LAPTOP);
    await page.goto('/thi-dau');
    await page.getByRole('link', { name: /Giao lưu tối nay/ }).first().click();
    await page.waitForURL(/\/thi-dau\/giao-luu\//);
    await settle(page, 2000);
    await page.screenshot({ ...JPEG, path: path.join(OUT, 'thi-dau.jpg') });
  },

  // 5. Điện thoại: /dat-san một sân một lúc, đã chọn giờ, thanh tóm tắt ở đáy.
  async 'dien-thoai'(browser) {
    const page = await newPage(browser, PHONE);
    const board = await openTomorrow(page);
    await pickFreeCell(board);
    // Dải ngày ngay dưới header 80 px, không để dòng chữ nào bị header cắt ngang.
    const strip = await page.getByRole('group', { name: 'Chọn ngày' }).boundingBox();
    await page.evaluate((y) => window.scrollBy(0, y), strip.y - 96);
    await settle(page);
    await page.screenshot({ ...JPEG, path: path.join(OUT, 'dien-thoai.jpg') });
  },

  // GIF: khách chọn giờ → đăng nhập giữa chừng → xác nhận → thấy lịch ở "Lịch của tôi".
  // Khung 1200×750 ở tỉ lệ 0.8 = ảnh 960×600, vẫn là bố cục laptop (≥ 1024 px).
  async 'dat-san-gif'(browser) {
    const page = await newPage(browser, { viewport: { width: 1200, height: 750 }, deviceScaleFactor: 0.8 });
    const gif = GIFEncoder();
    let frameNo = 0;
    const frame = async (delay) => {
      await page.waitForTimeout(250);
      const buf = await page.screenshot({ type: 'png' });
      // README_GIF_FRAMES=<thư mục>: lưu thêm từng khung để soát trước khi commit.
      if (process.env.README_GIF_FRAMES) {
        fs.mkdirSync(process.env.README_GIF_FRAMES, { recursive: true });
        frameNo += 1;
        fs.writeFileSync(path.join(process.env.README_GIF_FRAMES, `khung-${String(frameNo).padStart(2, '0')}.png`), buf);
      }
      const png = PNG.sync.read(buf);
      const palette = quantize(png.data, 128);
      gif.writeFrame(applyPalette(png.data, palette), png.width, png.height, { palette, delay });
    };

    const board = await openTomorrow(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await settle(page, 400);
    await frame(1600);
    await board.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -170));
    await frame(1200);
    await pickFreeCell(board);
    await frame(1500);
    await page.getByRole('button', { name: 'Đăng nhập để đặt' }).click();
    const dialog = page.getByRole('dialog', { name: 'Xác nhận đặt sân' });
    await dialog.waitFor();
    await frame(1800);
    await dialog.getByRole('button', { name: 'Đăng nhập để đặt sân' }).click();
    await page.waitForURL(/\/login/);
    await settle(page, 300);
    await frame(900);
    await page.getByLabel('Số điện thoại hoặc Email').fill(ACC.customer[0]);
    await page.getByLabel('Mật khẩu', { exact: false }).fill(ACC.customer[1]);
    await frame(1100);
    await page.getByRole('button', { name: /^đăng nhập/i }).click();
    await page.waitForURL(/\/dat-san/);
    await dialog.getByText('Lựa chọn của bạn được giữ nguyên').waitFor();
    await frame(2200);
    await dialog.getByRole('button', { name: 'Xác nhận đặt sân' }).click();
    await page.waitForURL(/\/my-bookings/);
    await page.getByRole('main').getByText(/Chờ xác nhận/i).first().waitFor();
    await settle(page, 500);
    await frame(3200);

    gif.finish();
    fs.writeFileSync(path.join(OUT, 'dat-san.gif'), gif.bytes());
  }
};

async function main() {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(shots);
  for (const n of names) if (!shots[n]) throw new Error(`Không có ảnh "${n}". Có: ${Object.keys(shots).join(', ')}`);
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome', headless: true });
  try {
    for (const n of names) {
      const t = Date.now();
      await shots[n](browser);
      console.log(`✓ ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
    }
  } finally {
    await browser.close();
  }
  for (const f of fs.readdirSync(OUT)) {
    console.log(`  ${f}  ${(fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0)} KB`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });

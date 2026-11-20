// M3 (kế hoạch 55), phần B3: gửi email nhắc lịch qua một máy chủ SMTP THẬT (Ethereal: hộp thư thử miễn phí, thư không tới người nhận nào).
// Chạy trong thư mục backend:  cd backend && DB_NAME=bd_b2_test node ../docs/05-extra/02-remediation/55-anh/m3-b3-email-ethereal.js
// Làm gì: tạo tài khoản Ethereal tạm → cấu hình MAIL_* → tạo lịch confirmed của khách demo bắt đầu sau ~60 phút →
// chạy đúng hàm quét NotificationService.sendDueReminders (như vòng 5 phút của server) → in kết quả SMTP + đường dẫn xem thư →
// quét lần hai (không được nhắc đôi) → dọn lịch/thông báo thử. Ghi m3-b3-log.json cạnh tệp này.
const path = require('path');
const fs = require('fs');
const cwd = process.cwd();
require(path.join(cwd, 'node_modules/dotenv')).config({ path: path.join(cwd, '.env') });
const nodemailer = require(path.join(cwd, 'node_modules/nodemailer'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const log = { at: new Date().toISOString() };
  const account = await nodemailer.createTestAccount();
  Object.assign(process.env, { MAIL_HOST: account.smtp.host, MAIL_PORT: String(account.smtp.port), MAIL_USER: account.user, MAIL_PASSWORD: account.pass, MAIL_FROM: 'Badminton Digital <no-reply@badminton.test>' });
  log.smtp = { host: account.smtp.host, port: account.smtp.port, hopThuThu: true };

  // Bọc sendMail để ghi lại thư thật sự được gửi đi (nội dung + phản hồi của máy chủ SMTP).
  const sent = [];
  const realCreate = nodemailer.createTransport.bind(nodemailer);
  nodemailer.createTransport = (...args) => {
    const transport = realCreate(...args);
    const realSend = transport.sendMail.bind(transport);
    transport.sendMail = async (options) => {
      const info = await realSend(options);
      sent.push({ to: options.to, subject: options.subject, text: options.text, ghiNhan: info.accepted, tuChoi: info.rejected, phanHoiSmtp: info.response, xemThu: nodemailer.getTestMessageUrl(info) });
      return info;
    };
    return transport;
  };

  const { Booking, Court, Customer, CustomerNotification, User, Branch, sequelize } = require(path.join(cwd, 'src/models'));
  const NotificationService = require(path.join(cwd, 'src/services/NotificationService'));
  const { localDateString, localTimeString, DEFAULT_TIMEZONE } = require(path.join(cwd, 'src/utils/dateTime'));

  const customer = await Customer.findOne({ where: { phone: '0903333333' } });
  const user = await User.findByPk(customer.userId, { attributes: ['id', 'email'] });
  log.khach = { coEmail: Boolean(user?.email || customer.email) };
  const court = await Court.findOne({ where: { status: 'active' } });
  const tz = (await Branch.findByPk(court.branchId)).timezone || DEFAULT_TIMEZONE;
  const start = new Date(Date.now() + 60 * 60000);
  const end = new Date(start.getTime() + 3600000);
  const booking = await Booking.create({
    branchId: court.branchId, courtId: court.id, customerId: customer.id, status: 'confirmed',
    bookingDate: localDateString(start, tz), startTime: localTimeString(start, tz), endTime: localTimeString(end, tz),
    createdBy: customer.userId, createdAt: new Date(Date.now() - 86400000)
  });
  log.lich = { id: booking.id, ngay: booking.bookingDate, gio: `${booking.startTime}-${booking.endTime}` };

  try {
    log.quetLan1 = { soLichDuocNhac: await NotificationService.sendDueReminders({}) };
    for (let i = 0; i < 30 && !sent.length; i++) await sleep(500); // email gửi nền sau commit
    log.email = sent;
    const row = await CustomerNotification.findOne({ where: { bookingId: booking.id }, order: [['id', 'DESC']] });
    log.thongBaoTrongApp = row ? { type: row.type, title: row.title, body: row.body } : null;
    log.quetLan2 = { soLichDuocNhac: await NotificationService.sendDueReminders({}) };
    await sleep(1500);
    log.tongSoEmailSauHaiLanQuet = sent.length;
    log.khongNhacDoi = log.quetLan2.soLichDuocNhac === 0 && sent.length === 1;
  } finally {
    await CustomerNotification.destroy({ where: { bookingId: booking.id } });
    await Booking.destroy({ where: { id: booking.id }, force: true });
    await sequelize.close();
  }
  fs.writeFileSync(path.join(__dirname, 'm3-b3-log.json'), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

// Kiểm chứng nhắc lịch trên DB thật (kế hoạch 51). Chạy: cd backend && DB_NAME=<db đã migrate+seed> node ../docs/05-extra/02-remediation/51-anh/kiem-chung-nhac-lich.js
require('dotenv').config({ path: require('path').join(process.cwd(), '.env') });
const { Booking, Court, Customer, CustomerNotification, Branch, sequelize } = require('./src/models');
const NotificationService = require('./src/services/NotificationService');
const { localDateString, localTimeString, DEFAULT_TIMEZONE } = require('./src/utils/dateTime');

const out = [];
const say = (k, v) => { out.push([k, v]); console.log(k.padEnd(62), v); };
(async () => {
  const customer = await Customer.findOne({ where: { phone: '0903333333' } });
  const court = await Court.findOne({ where: { status: 'active' } });
  const branch = await Branch.findByPk(court.branchId);
  const tz = branch.timezone || DEFAULT_TIMEZONE;
  const now = new Date();
  const mk = async (offsetMin, extra = {}) => {
    const start = new Date(now.getTime() + offsetMin * 60000);
    const end = new Date(start.getTime() + 3600000);
    return Booking.create({ branchId: court.branchId, courtId: court.id, customerId: customer.id, status: 'confirmed',
      bookingDate: localDateString(start, tz), startTime: localTimeString(start, tz), endTime: localTimeString(end, tz),
      createdBy: customer.userId, ...extra });
  };
  const created = [];
  try {
    const inWindow = await mk(60, { createdAt: new Date(now.getTime() - 86400000) }); created.push(inWindow);
    const tooFar = await mk(300, { createdAt: new Date(now.getTime() - 86400000) }); created.push(tooFar);
    const justBooked = await mk(60); created.push(justBooked);                        // khách vừa đặt: không nhắc thừa
    const pending = await mk(60, { status: 'pending', createdAt: new Date(now.getTime() - 86400000) }); created.push(pending);
    const before = await CustomerNotification.count({ where: { type: 'booking.reminder', customerId: customer.id } });

    say('Lần quét 1: số lịch được nhắc (mong đợi 1)', await NotificationService.sendDueReminders({ now }));
    const after = await CustomerNotification.findAll({ where: { type: 'booking.reminder', customerId: customer.id }, order: [['id', 'DESC']], limit: 5 });
    say('Thông báo nhắc mới tạo (mong đợi 1)', after.length - before);
    say('Nội dung', `${after[0].title} | ${after[0].body}`);
    for (const [name, b] of Object.entries({ inWindow, tooFar, justBooked, pending })) { await b.reload(); say(`reminder_sent_at — ${name}`, b.reminderSentAt ? 'ĐÃ ĐÁNH DẤU' : 'null'); }
    say('Lần quét 2 ngay sau đó: số lịch được nhắc (mong đợi 0)', await NotificationService.sendDueReminders({ now }));
    say('Quét sau 3 giờ: lịch "tooFar" (còn 2 giờ) được nhắc (mong đợi 1)', await NotificationService.sendDueReminders({ now: new Date(now.getTime() + 3 * 3600000) }));
  } finally {
    await CustomerNotification.destroy({ where: { bookingId: created.map((b) => b.id) } });
    await Booking.destroy({ where: { id: created.map((b) => b.id) }, force: true });
    await sequelize.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

// Dựng dữ liệu cho cảnh "nhắc lịch" của chup-truoc-sau.js. Chạy: cd backend && DB_NAME=<db> node ../docs/.../54-anh/prep-reminder.js make|run|clean <id>
// make  : tạo lịch confirmed của khách demo bắt đầu sau ~60 phút, đã đặt từ hôm qua → in {id}
// run   : nếu code đang chạy CÓ NotificationService.sendDueReminders thì gọi nó (như vòng quét 5 phút) → in số lịch được nhắc
// clean : xoá lịch và thông báo của lịch đó
require(require('path').join(process.cwd(), 'node_modules/dotenv')).config({ path: require('path').join(process.cwd(), '.env') });
const { Booking, Court, Customer, CustomerNotification, Branch, sequelize } = require(require('path').join(process.cwd(), 'src/models'));
const NotificationService = require(require('path').join(process.cwd(), 'src/services/NotificationService'));
const { localDateString, localTimeString, DEFAULT_TIMEZONE } = require(require('path').join(process.cwd(), 'src/utils/dateTime'));

(async () => {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'make') {
    const customer = await Customer.findOne({ where: { phone: '0903333333' } });
    const court = await Court.findOne({ where: { status: 'active' } });
    const tz = (await Branch.findByPk(court.branchId)).timezone || DEFAULT_TIMEZONE;
    const start = new Date(Date.now() + 60 * 60000);
    const end = new Date(start.getTime() + 3600000);
    const b = await Booking.create({
      branchId: court.branchId, courtId: court.id, customerId: customer.id, status: 'confirmed',
      bookingDate: localDateString(start, tz), startTime: localTimeString(start, tz), endTime: localTimeString(end, tz),
      createdBy: customer.userId, createdAt: new Date(Date.now() - 86400000)
    });
    console.log(JSON.stringify({ id: b.id }));
  } else if (cmd === 'run') {
    console.log(JSON.stringify({ hasReminders: typeof NotificationService.sendDueReminders === 'function', reminded: typeof NotificationService.sendDueReminders === 'function' ? await NotificationService.sendDueReminders({}) : 0 }));
  } else if (cmd === 'clean') {
    await CustomerNotification.destroy({ where: { bookingId: Number(arg) } });
    await Booking.destroy({ where: { id: Number(arg) }, force: true });
    console.log(JSON.stringify({ cleaned: Number(arg) }));
  }
  await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });

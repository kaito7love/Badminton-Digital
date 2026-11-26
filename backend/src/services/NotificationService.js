const logger = require('../utils/logger');
const { Op } = require('sequelize');
const { CustomerNotification, Customer, User, Court, Booking, Branch, sequelize } = require('../models');
const { isReminderDue } = require('../utils/reminderPolicy');
const { DEFAULT_TIMEZONE, localDateString } = require('../utils/dateTime');
const SettingService = require('./SettingService');
const { buildNotification, buildOrderNotification, TYPES } = require('../utils/notificationMessages');
const { isMailConfigured, sendBookingNotificationEmail } = require('../utils/mailer');

const READ_RETENTION_DAYS = 30;
const ALL_RETENTION_DAYS = 90;

/**
 * Thông báo trong ứng dụng cho khách + email cộng thêm (kế hoạch 43).
 *
 * `notifyBooking` ghi trong CÙNG transaction với thay đổi trạng thái lịch (nên trạng thái và thông báo cùng thành
 * công hoặc cùng thất bại); email chỉ gửi SAU commit, nuốt lỗi — không bao giờ làm hỏng thao tác của nhân viên.
 */
class NotificationService {
  static get TYPES() {
    return TYPES;
  }

  /** Mô tả khung của một lịch (kèm tên sân) — dùng làm "trước khi đổi" cho thông báo đổi lịch. */
  static async describeSlot(booking, { transaction = null } = {}) {
    const court = await Court.findByPk(booking.courtId, { attributes: ['id', 'name'], transaction });
    return {
      courtName: court?.name,
      bookingDate: booking.bookingDate,
      startTime: booking.startTime,
      endTime: booking.endTime
    };
  }

  /**
   * Tạo thông báo cho khách của `booking` (nếu khách có tài khoản). Trả về `{ notification, delivery }` hoặc
   * null khi không có ai để báo (khách vãng lai không tài khoản).
   */
  static async notifyBooking(type, booking, { transaction, previous = null } = {}) {
    if (!booking?.customerId) return null;
    const customer = await Customer.findByPk(booking.customerId, {
      attributes: ['id', 'userId', 'fullName', 'email'],
      transaction
    });
    if (!customer || !customer.userId) return null;

    const slot = await NotificationService.describeSlot(booking, { transaction });
    const { title, body } = buildNotification(type, slot, { previous });
    const notification = await CustomerNotification.create({
      customerId: customer.id,
      branchId: booking.branchId || null,
      type,
      title,
      body,
      bookingId: booking.id
    }, { transaction });
    return { notification, delivery: { customerId: customer.id, userId: customer.userId, fullName: customer.fullName, fallbackEmail: customer.email } };
  }

  /**
   * Thông báo về một đơn hàng online cho khách của đơn (nếu khách có tài khoản) — kế hoạch 71 · E3. Cùng dạng kết
   * quả với `notifyBooking`, ghi trong transaction của nơi gọi; `bookingId` để trống.
   */
  static async notifyOrder(type, order, { transaction } = {}) {
    if (!order?.customerId) return null;
    const customer = await Customer.findByPk(order.customerId, {
      attributes: ['id', 'userId', 'fullName', 'email'],
      transaction
    });
    if (!customer || !customer.userId) return null;

    const { title, body } = buildOrderNotification(type, order);
    const notification = await CustomerNotification.create({
      customerId: customer.id,
      branchId: order.branchId || null,
      type,
      title,
      body,
      bookingId: null
    }, { transaction });
    return { notification, delivery: { customerId: customer.id, userId: customer.userId, fullName: customer.fullName, fallbackEmail: customer.email } };
  }

  /**
   * Email cộng thêm — gọi SAU commit. Chỉ gửi khi đã cấu hình SMTP, khách có email và `notification_policy.email`
   * không bị tắt. Không bao giờ ném lỗi ra ngoài.
   */
  static deliverEmail(result) {
    if (!result?.notification || !isMailConfigured()) return;
    Promise.resolve().then(async () => {
      const policy = await SettingService.getNotificationPolicy();
      if (!policy.email) return;
      const user = await User.findByPk(result.delivery.userId, { attributes: ['id', 'email'] });
      const to = user?.email || result.delivery.fallbackEmail;
      if (!to) return;
      await sendBookingNotificationEmail({
        to,
        fullName: result.delivery.fullName,
        title: result.notification.title,
        body: result.notification.body
      });
    }).catch((err) => {
      logger.error({ notificationId: result.notification.id, errMessage: err.message }, 'Không gửi được email thông báo');
    });
  }

  // ---- nhắc lịch (kế hoạch 51) ---------------------------------------------------------------------------

  /**
   * Nhắc khách trước giờ chơi. Gọi từ vòng quét 5 phút của server.js.
   *
   * Mỗi lịch được "chiếm" bằng UPDATE có điều kiện `reminder_sent_at IS NULL` — chỉ một tiến trình thắng, nên hai
   * lần quét chồng nhau hay hai instance cũng không nhắc đôi. Thông báo ghi CÙNG transaction với cờ đã nhắc; email
   * gửi sau commit, nuốt lỗi. Chỉ nhắc lịch `confirmed` của khách có tài khoản. Trả về số lịch đã nhắc.
   */
  static async sendDueReminders({ now = new Date(), batch = 500 } = {}) {
    const { reminderMinutes } = await SettingService.getNotificationPolicy();
    if (!(reminderMinutes > 0)) return 0;

    // Lấy ngày hôm qua → ngày kia theo UTC để không sót lịch gần nửa đêm ở mọi múi giờ; lọc chính xác bên dưới.
    const day = (offset) => localDateString(new Date(now.getTime() + offset * 24 * 3600 * 1000), 'UTC');
    const candidates = await Booking.findAll({
      where: { status: 'confirmed', reminderSentAt: null, bookingDate: { [Op.between]: [day(-1), day(2)] } },
      order: [['bookingDate', 'ASC'], ['startTime', 'ASC']],
      limit: batch
    });
    if (!candidates.length) return 0;

    const branches = await Branch.findAll({ attributes: ['id', 'timezone'] });
    const timezoneOf = new Map(branches.map((b) => [b.id, b.timezone || DEFAULT_TIMEZONE]));
    let reminded = 0;

    for (const candidate of candidates) {
      const due = isReminderDue({
        booking: candidate,
        now,
        timezone: timezoneOf.get(candidate.branchId) || DEFAULT_TIMEZONE,
        minutes: reminderMinutes
      });
      if (!due) continue;

      const transaction = await sequelize.transaction();
      try {
        const [claimed] = await Booking.update(
          { reminderSentAt: now },
          { where: { id: candidate.id, status: 'confirmed', reminderSentAt: null }, transaction, silent: true }
        );
        if (!claimed) { await transaction.rollback(); continue; }
        const notified = await NotificationService.notifyBooking(TYPES.REMINDER, candidate, { transaction });
        await transaction.commit();
        NotificationService.deliverEmail(notified);
        reminded += 1;
      } catch (error) {
        await transaction.rollback();
        logger.error({ bookingId: candidate.id, errMessage: error.message }, 'Không nhắc được lịch đặt sân');
      }
    }
    return reminded;
  }

  // ---- phía khách đọc -------------------------------------------------------------------------------------

  static async list(customerId, { limit = 20, unreadOnly = false } = {}) {
    const where = { customerId };
    if (unreadOnly) where.readAt = null;
    const [items, unreadCount] = await Promise.all([
      CustomerNotification.findAll({ where, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit }),
      CustomerNotification.count({ where: { customerId, readAt: null } })
    ]);
    return { items, unreadCount };
  }

  /** Đánh dấu một thông báo của CHÍNH khách đã đọc; của người khác hoặc không có → null (route trả 404). */
  static async markRead(id, customerId) {
    const row = await CustomerNotification.findOne({ where: { id, customerId } });
    if (!row) return null;
    if (!row.readAt) await row.update({ readAt: new Date() });
    return row;
  }

  static async markAllRead(customerId) {
    const [updated] = await CustomerNotification.update(
      { readAt: new Date() },
      { where: { customerId, readAt: null } }
    );
    return updated;
  }

  /** Dọn: đã đọc > 30 ngày, mọi thông báo > 90 ngày. Gọi từ vòng quét 5 phút của server.js. */
  static async purgeOld(now = new Date()) {
    const days = (n) => new Date(now.getTime() - n * 24 * 3600 * 1000);
    return CustomerNotification.destroy({
      where: {
        [Op.or]: [
          { createdAt: { [Op.lt]: days(ALL_RETENTION_DAYS) } },
          { readAt: { [Op.ne]: null, [Op.lt]: days(READ_RETENTION_DAYS) } }
        ]
      }
    });
  }
}

module.exports = NotificationService;

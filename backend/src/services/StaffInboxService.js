const { Op } = require('sequelize');
const { ActivityLog, User, Role, Court } = require('../models');
const { actionsFor, matches, groupOf, LOGIN_BURST } = require('../utils/staffNotificationRules');
const { buildStaffNotification } = require('../utils/staffNotificationMessages');

// Thông báo của nhân sự = lát cắt của nhật ký (kế hoạch 44, phần B) + mốc "đã xem" riêng từng người
// (`users.notifications_seen_log_id`). Xem utils/staffNotificationRules.js để biết ai thấy gì.
const WINDOW_DAYS = 14; // chỉ xét sự kiện trong 14 ngày gần nhất
const CANDIDATES = 300; // và tối đa 300 dòng ứng viên mỗi lần — chuông là hộp thư gần đây, không phải kho lưu trữ
const DEFAULT_LIMIT = 30;

const roleName = (viewer) => viewer?.role?.name;

class StaffInboxService {
  /**
   * @param {object} viewer `req.user` (có `id`, `role.name`, `notificationsSeenLogId`)
   * @param {{ branchId?: number|null, limit?: number, group?: string, unreadOnly?: boolean, now?: Date }} options
   *   `branchId` bắt buộc với quản lý/nhân viên (chỉ thấy chi nhánh mình); admin xem gộp mọi chi nhánh.
   */
  static async list(viewer, { branchId = null, limit = DEFAULT_LIMIT, group = null, unreadOnly = false, now = new Date() } = {}) {
    const role = roleName(viewer);
    const seen = Number(viewer.notificationsSeenLogId) || 0;
    const since = new Date(now.getTime() - WINDOW_DAYS * 24 * 3600 * 1000);
    const isAdmin = role === 'admin';

    const actions = actionsFor(role);
    if (!actions.length) return { items: [], unreadCount: 0 };

    const where = {
      action: { [Op.in]: actions },
      createdAt: { [Op.gte]: since },
      [Op.and]: [{ [Op.or]: [{ userId: null }, { userId: { [Op.ne]: viewer.id } }] }]
    };
    if (!isAdmin) where.branchId = branchId;

    const rows = await ActivityLog.findAll({
      where,
      attributes: ['id', 'userId', 'branchId', 'action', 'targetId', 'oldValues', 'newValues', 'createdAt'],
      include: [{ model: User, as: 'user', attributes: ['id'], required: false, include: [{ model: Role, as: 'role', attributes: ['name'] }] }],
      order: [['id', 'DESC']],
      limit: CANDIDATES
    });

    let matched = rows
      .filter((r) => matches(role, r.action, r.user?.role?.name))
      .map((r) => ({ log: r, id: r.id }));

    if (isAdmin) {
      const burst = await StaffInboxService.loginBurst(now, viewer.id);
      if (burst) matched.push(burst);
    }
    matched.sort((a, b) => b.id - a.id);

    const courtIds = [...new Set(matched.map((m) => m.log.newValues?.courtId ?? m.log.oldValues?.courtId).filter(Boolean))];
    const courts = courtIds.length ? await Court.findAll({ where: { id: courtIds }, attributes: ['id', 'name'] }) : [];
    const courtNames = Object.fromEntries(courts.map((c) => [c.id, c.name]));

    const unreadCount = matched.filter((m) => m.id > seen && (!group || groupOf(m.log.action) === group)).length;
    let items = matched.map((m) => {
      const { title, body, link } = buildStaffNotification(m.log, { courtNames });
      return {
        id: m.id,
        createdAt: m.log.createdAt,
        action: m.log.action,
        group: groupOf(m.log.action),
        branchId: m.log.branchId ?? null,
        title, body, link,
        unread: m.id > seen
      };
    });
    if (group) items = items.filter((i) => i.group === group);
    if (unreadOnly) items = items.filter((i) => i.unread);
    return { items: items.slice(0, limit), unreadCount };
  }

  /** ≥ `count` lần đăng nhập thất bại trong `minutes` phút → MỘT thông báo gộp (id = dòng mới nhất, để mốc "đã xem" hoạt động). */
  static async loginBurst(now, viewerId) {
    const since = new Date(now.getTime() - LOGIN_BURST.minutes * 60 * 1000);
    const failed = await ActivityLog.findAll({
      where: { action: LOGIN_BURST.action, createdAt: { [Op.gte]: since } },
      attributes: ['id', 'branchId', 'createdAt'],
      order: [['id', 'DESC']],
      limit: 200
    });
    if (failed.length < LOGIN_BURST.count) return null;
    const newest = failed[0];
    return {
      id: newest.id,
      log: { id: newest.id, userId: null, branchId: null, action: LOGIN_BURST.action, targetId: null, oldValues: null, newValues: { count: failed.length, minutes: LOGIN_BURST.minutes }, createdAt: newest.createdAt, user: null },
      viewerId
    };
  }

  /** Đánh dấu "đã đọc hết": mốc của người này nhảy lên id mới nhất họ đang thấy (không bao giờ lùi). */
  static async markAllRead(viewer, options = {}) {
    const { items } = await StaffInboxService.list(viewer, { ...options, limit: CANDIDATES });
    const newest = items.reduce((max, i) => Math.max(max, i.id), 0);
    const seen = Number(viewer.notificationsSeenLogId) || 0;
    const next = Math.max(seen, newest);
    if (next > seen) await User.update({ notificationsSeenLogId: next }, { where: { id: viewer.id } });
    return { seenLogId: next };
  }
}

module.exports = StaffInboxService;
module.exports.DEFAULT_LIMIT = DEFAULT_LIMIT;

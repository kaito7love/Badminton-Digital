const { Op } = require('sequelize');
const { ActivityLog, Employee, User, Role, Branch } = require('../models');
const { getPagination, getPagingData } = require('../utils/pagination');
const { startOfLocalDay, endOfLocalDay, DEFAULT_TIMEZONE } = require('../utils/dateTime');
const { csvRow } = require('../utils/auditHelpers');
const AuditService = require('./AuditService');

// Nhật ký kiểm toán TOÀN HỆ THỐNG cho admin (kế hoạch 44, phần A). Khác AuditService.list (một chi nhánh, cho quản lý).
const EXPORT_MAX_ROWS = 50000;
const EXPORT_BATCH = 1000;
const SENSITIVE_ACTIONS = ['setting.updated', 'invoice.voided', 'employee.deleted', 'employee.role_changed', 'auth.password_reset_completed'];

const INCLUDE = [
  { model: User, as: 'user', attributes: ['id', 'fullName', 'email'], include: [{ model: Role, as: 'role', attributes: ['name'] }] },
  { model: Employee, as: 'employee', attributes: ['id', 'position'] },
  { model: Branch, as: 'branch', attributes: ['id', 'name'] }
];

const escapeLike = (value) => String(value).replace(/[\\%_]/g, (c) => `\\${c}`);

/** `auth.*` → mọi hành động bắt đầu bằng `auth.`; nhiều giá trị cách nhau dấu phẩy. */
const actionCondition = (raw) => {
  const parts = String(raw).split(',').map((p) => p.trim()).filter(Boolean).slice(0, 20);
  if (!parts.length) return null;
  const exact = parts.filter((p) => !p.endsWith('*'));
  const likes = parts.filter((p) => p.endsWith('*')).map((p) => ({ [Op.like]: `${escapeLike(p.slice(0, -1))}%` }));
  const ors = [...(exact.length ? [{ [Op.in]: exact }] : []), ...likes];
  return ors.length === 1 ? ors[0] : { [Op.or]: ors };
};

const buildWhere = async (query) => {
  const where = {};
  if (query.branchId) where.branchId = Number(query.branchId);
  if (query.actorId) where.userId = Number(query.actorId);
  if (query.targetType) where.targetType = query.targetType;
  if (query.targetId) where.targetId = Number(query.targetId);
  if (query.outcome) where.outcome = query.outcome;
  if (query.requestId) where.requestId = query.requestId;
  if (query.ip) where.ip = query.ip;
  if (query.action) {
    const cond = actionCondition(query.action);
    if (cond) where.action = cond;
  }
  if (query.from || query.to) {
    const branch = query.branchId ? await Branch.findByPk(Number(query.branchId), { attributes: ['timezone'] }) : null;
    const tz = branch?.timezone || DEFAULT_TIMEZONE;
    where.createdAt = {};
    // Neo 12:00Z rồi cắt theo giờ địa phương — cùng khuôn với AuditService.list.
    if (query.from) where.createdAt[Op.gte] = startOfLocalDay(new Date(`${query.from}T12:00:00Z`), tz);
    if (query.to) where.createdAt[Op.lte] = endOfLocalDay(new Date(`${query.to}T12:00:00Z`), tz);
  }
  const include = INCLUDE.map((i) => ({ ...i }));
  if (query.role) {
    include[0] = { ...include[0], required: true, include: [{ model: Role, as: 'role', attributes: ['name'], where: { name: query.role }, required: true }] };
  }
  if (query.q) {
    const like = `%${escapeLike(query.q)}%`;
    include[0] = { ...include[0], required: true, where: { [Op.or]: [{ email: { [Op.like]: like } }, { fullName: { [Op.like]: like } }] } };
  }
  return { where, include };
};

class SystemAuditService {
  static async list(query) {
    const { page, limit, offset } = getPagination(query);
    const { where, include } = await buildWhere(query);
    const data = await ActivityLog.findAndCountAll({ where, include, limit, offset, order: [['id', 'DESC']], distinct: true });
    return getPagingData(data, page, limit);
  }

  /** Một dòng đầy đủ + các dòng CÙNG `requestId` (xem trọn một thao tác). */
  static async getById(id) {
    const row = await ActivityLog.findByPk(id, { include: INCLUDE });
    if (!row) {
      const error = new Error('Không tìm thấy dòng nhật ký');
      error.statusCode = 404;
      throw error;
    }
    const related = row.requestId
      ? await ActivityLog.findAll({ where: { requestId: row.requestId, id: { [Op.ne]: row.id } }, include: INCLUDE, order: [['id', 'ASC']], limit: 50 })
      : [];
    return { entry: row, related };
  }

  /** Giá trị có thật để dựng bộ lọc. */
  static async facets() {
    const [actions, branches, roles] = await Promise.all([
      ActivityLog.findAll({ attributes: ['action'], group: ['action'], order: [['action', 'ASC']], raw: true }),
      Branch.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] }),
      Role.findAll({ attributes: ['name'], order: [['id', 'ASC']] })
    ]);
    return { actions: actions.map((a) => a.action), branches, roles: roles.map((r) => r.name) };
  }

  /** Thẻ tóm tắt 24 giờ qua. */
  static async summary(now = new Date()) {
    const since = new Date(now.getTime() - 24 * 3600 * 1000);
    const base = { createdAt: { [Op.gte]: since } };
    const [failedLogins, sensitive, active] = await Promise.all([
      ActivityLog.count({ where: { ...base, action: 'auth.login_failed' } }),
      ActivityLog.count({ where: { ...base, action: { [Op.in]: SENSITIVE_ACTIONS } } }),
      ActivityLog.count({ where: { ...base, userId: { [Op.ne]: null } }, distinct: true, col: 'user_id' })
    ]);
    return { since: since.toISOString(), failedLogins, sensitiveActions: sensitive, activeUsers: active };
  }

  /**
   * Xuất CSV (UTF-8 BOM để Excel đọc đúng tiếng Việt), tối đa EXPORT_MAX_ROWS dòng, đọc theo lô bằng con trỏ id nên
   * không nạp cả bảng. Ghi `audit.exported` SAU khi xuất xong. `write` nhận từng đoạn chuỗi.
   */
  static async exportCsv(query, actor, write, { requestId = null } = {}) {
    const { where, include } = await buildWhere(query);
    write('﻿' + csvRow(['id', 'Thời gian (UTC)', 'Người thực hiện', 'Email', 'Vai trò', 'Chi nhánh', 'Hành động', 'Đối tượng', 'Mã đối tượng', 'Kết quả', 'IP', 'Thiết bị', 'Mã request', 'Giá trị cũ', 'Giá trị mới']) + '\r\n');
    let cursor = null;
    let written = 0;
    while (written < EXPORT_MAX_ROWS) {
      const rows = await ActivityLog.findAll({
        where: cursor ? { ...where, id: { [Op.lt]: cursor } } : where,
        include,
        order: [['id', 'DESC']],
        limit: Math.min(EXPORT_BATCH, EXPORT_MAX_ROWS - written)
      });
      if (!rows.length) break;
      for (const r of rows) {
        write(csvRow([
          r.id, r.createdAt?.toISOString?.() || r.createdAt, r.user?.fullName, r.user?.email, r.user?.role?.name,
          r.branch?.name, r.action, r.targetType, r.targetId, r.outcome, r.ip, r.userAgent, r.requestId, r.oldValues, r.newValues
        ]) + '\r\n');
      }
      written += rows.length;
      cursor = rows[rows.length - 1].id;
      if (rows.length < EXPORT_BATCH) break;
    }
    await AuditService.recordSafe({
      actor, action: 'audit.exported', targetType: 'activity_log', targetId: null,
      newValues: { filters: query, rows: written, truncated: written >= EXPORT_MAX_ROWS }, requestId
    });
    return written;
  }
}

module.exports = SystemAuditService;
module.exports.EXPORT_MAX_ROWS = EXPORT_MAX_ROWS;

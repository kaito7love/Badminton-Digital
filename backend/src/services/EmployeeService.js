const { Op } = require("sequelize");
const { Employee, User, Role, ActivityLog, UserSession, sequelize } = require("../models");
const bcrypt = require("bcrypt");
const { getPagination, getPagingData } = require("../utils/pagination");
const { normalizePhone, isValidPhone } = require("../utils/phone");
const { assertNotLockedDemoAccount } = require("../utils/demoMode");
const AuditService = require('./AuditService');

class EmployeeService {
  /**
   * Ai được sửa (`update`) hay xoá (`delete`) tài khoản nhân viên nào. Lọc theo
   * chi nhánh thôi là chưa đủ: quản lý chi nhánh chính từng sửa được cả tài
   * khoản admin (đổi email sang hộp thư của mình rồi "quên mật khẩu") và xoá
   * được chủ sân khỏi hệ thống.
   *
   * | Người thao tác | Sửa SĐT/vị trí/ca          | Xoá                                      |
   * |----------------|----------------------------|------------------------------------------|
   * | admin          | mọi người                  | employee, branch_manager — trừ chính mình |
   * | branch_manager | employee cùng chi nhánh    | employee cùng chi nhánh                   |
   *
   * Cho đi làm lại (`restore`, kế hoạch 80): cùng luật với xoá — ai cho nghỉ được người nào thì
   * cho người đó đi làm lại được.
   *
   * Hàm thuần: nhận `actor`/`targetUser` đã nạp sẵn `role.name`, không chạm DB.
   * Frontend có bản sao cùng bảng ở `utils/roles.js#canManageStaff`.
   */
  static assertCanManage({ actor, targetUser, action }) {
    if (action !== "update" && action !== "delete" && action !== "restore") {
      throw new Error(`assertCanManage: action không hợp lệ "${action}"`);
    }
    const deny = (message) => {
      const error = new Error(message);
      error.statusCode = 403;
      throw error;
    };

    const verb = action === "restore" ? "cho đi làm lại" : "xoá";
    const actorRole = actor?.role?.name;
    const targetRole = targetUser?.role?.name;
    const isSelf = Boolean(actor?.id) && actor.id === targetUser?.id;

    if (actorRole === "admin") {
      if (action === "update") return;
      if (isSelf) deny(`Không thể tự ${verb} tài khoản của chính mình.`);
      if (targetRole === "admin") deny(`Không thể ${verb} tài khoản admin.`);
      if (!["employee", "branch_manager"].includes(targetRole)) {
        deny(`Không xác định được vai trò của tài khoản này nên không ${verb}.`);
      }
      return;
    }

    if (actorRole === "branch_manager") {
      if (isSelf) deny("Không thể tự sửa hoặc xoá tài khoản của chính mình — nhờ admin thực hiện.");
      if (targetRole !== "employee") {
        deny(action === "restore"
          ? "Quản lý chi nhánh chỉ được cho đi làm lại tài khoản nhân viên, không đụng tới admin hay quản lý khác."
          : "Quản lý chi nhánh chỉ được sửa hoặc xoá tài khoản nhân viên, không đụng tới admin hay quản lý khác.");
      }
      return;
    }

    deny("Bạn không có quyền quản lý tài khoản nhân viên.");
  }

  /**
   * Tài khoản gắn với hồ sơ nhân viên, kèm vai trò — đọc riêng, không join vào
   * câu SELECT ... FOR UPDATE: join bảng roles vào đó là khoá luôn dòng role
   * dùng chung, mọi lượt sửa nhân viên khác phải xếp hàng chờ.
   */
  static async findAccountWithRole(userId, transaction, { includeDeleted = false } = {}) {
    if (!userId) return null;
    return User.findByPk(userId, {
      paranoid: !includeDeleted,
      // email: để nhận ra tài khoản demo dùng chung (utils/demoMode.js).
      attributes: ["id", "email"],
      include: [{ model: Role, as: "role", attributes: ["id", "name"] }],
      transaction,
    });
  }

  static async getAllEmployees(query, branchId = null) {
    const { page, limit, offset } = getPagination(query);

    const data = await Employee.findAndCountAll({
      where: branchId ? { branchId } : undefined,
      limit,
      offset,
      order: [["id", "DESC"]],
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "fullName", "email", "phone"],
          include: [{ model: Role, as: "role", attributes: ["id", "name"] }],
        },
      ],
    });

    return getPagingData(data, page, limit);
  }

  static async getEmployeeById(id, branchId = null) {
    const employee = await Employee.findOne({
      where: { id, ...(branchId ? { branchId } : {}) },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "fullName", "email", "phone"],
          include: [{ model: Role, as: "role", attributes: ["id", "name"] }],
        },
      ],
    });

    if (!employee) {
      const error = new Error("Employee not found");
      error.statusCode = 404;
      throw error;
    }

    return employee;
  }

  static async createEmployee(data, context) {
    if (!context.branchId) {
      const error = new Error('Không xác định được chi nhánh nhân viên');
      error.statusCode = 400;
      throw error;
    }
    const transaction = await sequelize.transaction();
    try {
      // paranoid: false — tài khoản đã nghỉ việc (xoá mềm) vẫn giữ email/SĐT (UNIQUE ở DB); báo rõ để người dùng
      // cho người đó đi làm lại thay vì nhận lỗi trùng khó hiểu.
      const RETIRED_HINT = "thuộc một nhân viên đã nghỉ việc — mở tab \"Đã nghỉ\" để cho người đó đi làm lại.";
      const existingUser = await User.findOne({
        where: { email: data.email },
        paranoid: false,
        transaction,
      });
      if (existingUser) {
        const error = new Error(existingUser.deletedAt ? `Email này ${RETIRED_HINT}` : "Email already exists");
        error.statusCode = existingUser.deletedAt ? 409 : 400;
        throw error;
      }

      const phone = normalizePhone(data.phone);
      if (!isValidPhone(phone)) {
        const error = new Error("Số điện thoại nhân viên không hợp lệ");
        error.statusCode = 400;
        throw error;
      }
      const existingPhone = await User.findOne({ where: { phone }, paranoid: false, transaction });
      if (existingPhone) {
        const error = new Error(existingPhone.deletedAt ? `Số điện thoại này ${RETIRED_HINT}` : "Số điện thoại này đã có tài khoản khác");
        error.statusCode = 409;
        throw error;
      }

      const role = await Role.findOne({
        where: { name: "employee" },
        transaction,
      });
      if (!role) {
        const error = new Error('Không tìm thấy role employee');
        error.statusCode = 500;
        throw error;
      }
      const roleId = role.id;

      const passwordHash = await bcrypt.hash(data.password, 10);
      const user = await User.create(
        {
          fullName: data.fullName || data.name || "Nhân viên mới",
          email: data.email,
          phone,
          passwordHash,
          roleId,
        },
        { transaction },
      );

      const employee = await Employee.create(
        {
          userId: user.id,
          branchId: context.branchId,
          position: data.position || "Staff",
          shift: data.shift || "Full-time",
          hiredAt: data.hiredAt || new Date().toISOString().slice(0, 10),
        },
        { transaction },
      );

      await AuditService.record({ actor: context.actor, branchId: context.branchId, action: 'employee.created', targetType: 'employee', targetId: employee.id, newValues: employee.toJSON(), requestId: context.requestId, transaction });

      await transaction.commit();

      return await EmployeeService.getEmployeeById(employee.id, context.branchId);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  static async updateEmployee(id, data, context = {}) {
    const transaction = await sequelize.transaction();
    try {
      const employee = await Employee.findOne({
        where: { id, ...(context.branchId ? { branchId: context.branchId } : {}) },
        // `version` phải có: User bật optimistic locking, thiếu cột này thì lệnh
        // cập nhật SĐT bên dưới luôn ném OptimisticLockError.
        include: [{ model: User, as: "user", attributes: ["id", "fullName", "email", "phone", "version"] }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!employee) {
        const error = new Error("Employee not found");
        error.statusCode = 404;
        throw error;
      }
      EmployeeService.assertCanManage({
        actor: context.actor,
        targetUser: await EmployeeService.findAccountWithRole(employee.userId, transaction),
        action: "update",
      });
      const oldValues = employee.toJSON();
      await employee.update({
        position: data.position !== undefined ? data.position : employee.position,
        shift: data.shift !== undefined ? data.shift : employee.shift,
      }, { transaction });
      // Không nhận `email` nữa (validation trả 400): email là danh tính đăng nhập
      // và là nơi nhận link đặt lại mật khẩu — đổi được qua đây là chiếm được
      // tài khoản.
      if (data.phone !== undefined && employee.user) {
        assertNotLockedDemoAccount(employee.user);
        const phone = normalizePhone(data.phone);
        if (!isValidPhone(phone)) {
          const error = new Error("Số điện thoại nhân viên không hợp lệ");
          error.statusCode = 400;
          throw error;
        }
        const existingPhone = await User.findOne({
          where: { phone, id: { [Op.ne]: employee.user.id } },
          transaction,
        });
        if (existingPhone) {
          const error = new Error("Số điện thoại này đã có tài khoản khác");
          error.statusCode = 409;
          throw error;
        }
        await employee.user.update({ phone }, { transaction });
      }
      await AuditService.record({ actor: context.actor, branchId: employee.branchId, action: 'employee.updated', targetType: 'employee', targetId: employee.id, oldValues, newValues: employee.toJSON(), requestId: context.requestId, transaction });
      await transaction.commit();
      return await EmployeeService.getEmployeeById(id, context.branchId);
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async deleteEmployee(id, context = {}) {
    const transaction = await sequelize.transaction();
    try {
      const employee = await Employee.findOne({ where: { id, ...(context.branchId ? { branchId: context.branchId } : {}) }, transaction, lock: transaction.LOCK.UPDATE });
      if (!employee) {
        const error = new Error("Employee not found");
        error.statusCode = 404;
        throw error;
      }
      const targetUser = await EmployeeService.findAccountWithRole(employee.userId, transaction);
      EmployeeService.assertCanManage({ actor: context.actor, targetUser, action: "delete" });
      assertNotLockedDemoAccount(targetUser);
      const userId = employee.userId;
      const oldValues = employee.toJSON();
      await employee.destroy({ transaction });
      if (userId) {
        await User.destroy({ where: { id: userId }, transaction });
        // Đăng xuất mọi thiết bị ngay — nếu không, các phiên cũ sẽ sống lại khi cho đi làm lại.
        await UserSession.destroy({ where: { userId }, transaction });
      }
      await AuditService.record({ actor: context.actor, branchId: employee.branchId, action: 'employee.deleted', targetType: 'employee', targetId: employee.id, oldValues, requestId: context.requestId, transaction });
      await transaction.commit();
      return true;
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Nhân viên đã nghỉ (kế hoạch 80, chủ dự án 2026-12-15). "Cho nghỉ việc" là xoá mềm (Employee/User paranoid), nên
   * dòng vẫn còn với `deleted_at`; ở đây đọc lại chúng, cùng phạm vi chi nhánh như danh sách đang làm.
   */
  static async getRetiredEmployees(query, branchId = null) {
    const { page, limit, offset } = getPagination(query);
    const data = await Employee.findAndCountAll({
      paranoid: false,
      where: { deletedAt: { [Op.ne]: null }, ...(branchId ? { branchId } : {}) },
      limit,
      offset,
      order: [["deletedAt", "DESC"], ["id", "DESC"]],
      include: [
        {
          model: User,
          as: "user",
          paranoid: false,
          attributes: ["id", "fullName", "email", "phone"],
          include: [{ model: Role, as: "role", attributes: ["id", "name"] }],
        },
      ],
    });
    return getPagingData(data, page, limit);
  }

  /**
   * Cho đi làm lại: gỡ `deleted_at` ở cả hồ sơ nhân viên lẫn tài khoản. Mật khẩu giữ như cũ. Không cần kiểm trùng
   * email/SĐT: hai cột có UNIQUE ở DB và dòng đã xoá mềm vẫn giữ chỗ, nên không ai lấy được trong lúc người này nghỉ.
   * Phiên đăng nhập cũ bị xoá và `token_version` tăng, để token cấp trước lúc nghỉ không dùng lại được.
   */
  static async restoreEmployee(id, context = {}) {
    const transaction = await sequelize.transaction();
    try {
      const employee = await Employee.findOne({
        paranoid: false,
        where: { id, deletedAt: { [Op.ne]: null }, ...(context.branchId ? { branchId: context.branchId } : {}) },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!employee) {
        const error = new Error("Không tìm thấy nhân viên đã nghỉ này.");
        error.statusCode = 404;
        throw error;
      }
      const targetUser = await EmployeeService.findAccountWithRole(employee.userId, transaction, { includeDeleted: true });
      EmployeeService.assertCanManage({ actor: context.actor, targetUser, action: "restore" });
      const oldValues = employee.toJSON();
      await Employee.restore({ where: { id: employee.id }, transaction });
      if (employee.userId) {
        await User.restore({ where: { id: employee.userId }, transaction });
        await User.update(
          { tokenVersion: sequelize.literal("token_version + 1") },
          { where: { id: employee.userId }, transaction },
        );
        await UserSession.destroy({ where: { userId: employee.userId }, transaction });
      }
      await AuditService.record({ actor: context.actor, branchId: employee.branchId, action: 'employee.restored', targetType: 'employee', targetId: employee.id, oldValues, requestId: context.requestId, transaction });
      await transaction.commit();
      return await EmployeeService.getEmployeeById(employee.id, context.branchId);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  static async getActivityLogs(employeeId, branchId = null) {
    const employee = await Employee.findOne({ where: { id: employeeId, ...(branchId ? { branchId } : {}) } });
    if (!employee) {
      const error = new Error("Employee not found");
      error.statusCode = 404;
      throw error;
    }

    return await ActivityLog.findAll({
      where: { employeeId, ...(branchId ? { branchId } : {}) },
      attributes: { exclude: ["ip", "userAgent"] }, // IP/thiết bị chỉ admin xem (kế hoạch 44)
      order: [["createdAt", "DESC"]],
      limit: 100,
    });
  }
}

module.exports = EmployeeService;

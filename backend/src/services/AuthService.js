const logger = require('../utils/logger');
const bcrypt = require("bcrypt");
const { Op } = require("sequelize");
const { User, UserSession, Role, Employee, Customer, Branch, sequelize } = require("../models");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashRefreshToken,
  refreshTokenMatches,
  generateResetToken,
  decodeResetToken,
  verifyResetToken,
} = require("../utils/jwt");
const { sendPasswordResetEmail } = require("../utils/mailer");
const CustomerService = require("./CustomerService");
const { normalizePhone, looksLikePhone, isValidPhone } = require("../utils/phone");
const { assertNotLockedDemoAccount } = require("../utils/demoMode");
const { assertPassword } = require("../utils/passwordPolicy");
const { describeDevice, maskIp } = require("../utils/deviceLabel");

// Hash giả (cost 10 như hash thật, sinh một lần lúc nạp module) để đường "không có tài khoản" của `login`
// cũng tốn một lần bcrypt.compare — xem R5.
// R3: sau khi xoay, token CŨ vẫn được nhận access token mới trong chừng này mili giây — hai tab/luồng SSE
// refresh cùng lúc không đá nhau ra khỏi phiên (xem refreshAccessToken).
const REFRESH_GRACE_MS = 30 * 1000;

// B2: mỗi thiết bị một phiên. Quá trần thì phiên dùng lâu nhất bị bỏ; phiên không dùng quá chừng này ngày thì dọn
// (refresh token sống 7 ngày kể từ lần xoay gần nhất, +1 ngày dự phòng lệch đồng hồ).
const MAX_SESSIONS_PER_USER = 10;
const SESSION_IDLE_PURGE_DAYS = 8;

const TIMING_DUMMY_HASH = bcrypt.hashSync(require("crypto").randomBytes(16).toString("hex"), 10);

// Model User mặc định không nạp passwordHash/refreshToken (defaultScope). Chỉ
// các hàm ở file này thật sự cần so mật khẩu, so refresh token hay ký reset
// token mới gọi User.scope("withSecrets").

class AuthService {
  /**
   * Mở một phiên mới cho một thiết bị: ký refresh token mang `sid`, lưu sha256 của nó trên dòng `user_sessions`.
   * `meta` (user-agent, IP) chỉ để người dùng nhận ra thiết bị — cắt ngắn, không dùng để xác thực.
   * Vượt trần MAX_SESSIONS_PER_USER thì bỏ các phiên dùng lâu nhất.
   */
  static async createSession(user, { userAgent = null, ip = null } = {}) {
    const sid = require("crypto").randomUUID();
    const refreshToken = generateRefreshToken(user, sid);
    await UserSession.create({
      sid,
      userId: user.id,
      refreshToken: hashRefreshToken(refreshToken),
      userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
      ip: ip ? String(ip).slice(0, 64) : null,
      lastUsedAt: new Date(),
    });
    const stale = await UserSession.findAll({
      where: { userId: user.id },
      attributes: ["id"],
      order: [["lastUsedAt", "DESC"], ["id", "DESC"]],
      offset: MAX_SESSIONS_PER_USER,
    });
    if (stale.length) await UserSession.destroy({ where: { id: stale.map((row) => row.id) } });
    return { sid, refreshToken };
  }

  /** Dọn phiên bỏ quên (gọi từ vòng quét 5 phút của server.js). */
  static async purgeExpiredSessions(now = new Date()) {
    const cutoff = new Date(now.getTime() - SESSION_IDLE_PURGE_DAYS * 24 * 3600 * 1000);
    return UserSession.destroy({ where: { lastUsedAt: { [Op.lt]: cutoff } } });
  }

  /**
   * `identifier` nhận cả số điện thoại lẫn email trong cùng một ô. Khách đặt
   * sân online hầu như chỉ có số điện thoại, còn nhân viên đã quen dùng email —
   * bắt họ chọn tab trước khi gõ là thêm một bước không cần thiết.
   *
   * Tham số `email` vẫn được chấp nhận để không phá các chỗ gọi cũ.
   */
  static async login({ identifier, email, password }, meta = {}) {
    const rawIdentity = String(identifier || email || "").trim();
    if (!rawIdentity) {
      const error = new Error("Vui lòng nhập số điện thoại hoặc email.");
      error.statusCode = 400;
      throw error;
    }

    const where = looksLikePhone(rawIdentity)
      ? { phone: normalizePhone(rawIdentity) }
      : { email: rawIdentity.toLowerCase() };

    const user = await User.scope("withSecrets").findOne({
      where,
      include: [{ model: Role, as: "role" }],
    });

    // Thông báo giống hệt nhau cho "không có tài khoản" và "sai mật khẩu":
    // phân biệt hai trường hợp là chỉ đường cho người dò xem số nào đã đăng ký.
    const rejectCredentials = () => {
      const error = new Error(
        "Số điện thoại/email hoặc mật khẩu không chính xác."
      );
      error.statusCode = 401;
      return error;
    };

    // Mật khẩu không phải chuỗi (object/mảng từ body JSON) coi như sai thay vì để bcrypt ném lỗi → 500.
    const candidate = typeof password === "string" ? password : "";

    // R5 (báo cáo 33): không có tài khoản thì vẫn tốn đúng MỘT lần bcrypt.compare — nếu trả lỗi ngay thì
    // thời gian phản hồi (≈6 ms so với ≈70 ms) cho biết số điện thoại/email nào đã đăng ký.
    if (!user) {
      await bcrypt.compare(candidate, TIMING_DUMMY_HASH);
      throw rejectCredentials();
    }

    const isMatch = await bcrypt.compare(candidate, user.passwordHash);
    if (!isMatch) throw rejectCredentials();

    // R6: chỉ báo "bị vô hiệu hóa" khi người gọi đã chứng minh biết mật khẩu — trước đó, ai cũng dò được
    // tài khoản nào đang bị khoá chỉ bằng mật khẩu bất kỳ.
    if (!user.isActive) {
      const error = new Error("Tài khoản đã bị vô hiệu hóa.");
      error.statusCode = 403;
      throw error;
    }

    // B2: mỗi lần đăng nhập mở MỘT PHIÊN MỚI, không đụng các phiên khác — đăng nhập ở thiết bị B không còn làm
    // refresh token của thiết bị A mất hiệu lực (báo cáo 47, R3; bằng chứng trước khi sửa: 49-anh/r3-*.txt).
    const { sid, refreshToken } = await AuthService.createSession(user, meta);
    const accessToken = generateAccessToken(user, sid);

    const userData = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role ? user.role.name : null,
    };

    return {
      user: userData,
      accessToken,
      refreshToken,
    };
  }

  static async refreshAccessToken(refreshTokenInput) {
    if (!refreshTokenInput) {
      const error = new Error("Refresh Token không được để trống.");
      error.statusCode = 400;
      throw error;
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshTokenInput);
    } catch (err) {
      const error = new Error("Refresh Token không hợp lệ hoặc đã hết hạn.");
      error.statusCode = 401;
      throw error;
    }

    const reject = () => {
      const error = new Error("Refresh Token không hợp lệ hoặc tài khoản đã bị khóa.");
      error.statusCode = 401;
      return error;
    };
    // Refresh token không mang `sid` là token của bản cũ (một refresh token cho cả tài khoản): không còn được
    // nhận — người dùng đăng nhập lại một lần sau khi nâng cấp.
    if (!decoded.sid) throw reject();

    const user = await User.findByPk(decoded.id, { include: [{ model: Role, as: "role" }] });
    if (!user || !user.isActive) throw reject();
    const session = await UserSession.findOne({ where: { sid: decoded.sid, userId: user.id } });
    if (!session) throw reject();

    // R3 — xoay vòng TRÊN PHIÊN NÀY: mỗi lần refresh thành công cấp refresh token MỚI, token cũ chuyển sang `previous_*`.
    if (refreshTokenMatches(refreshTokenInput, session.refreshToken)) {
      const newRefreshToken = generateRefreshToken(user, session.sid);
      // So-và-đổi (compare-and-swap) trên chính hash vừa đọc: hai request cùng token chỉ MỘT bên xoay được.
      const [rotated] = await UserSession.update(
        {
          refreshToken: hashRefreshToken(newRefreshToken),
          previousRefreshToken: session.refreshToken,
          previousRefreshExpiresAt: new Date(Date.now() + REFRESH_GRACE_MS),
          lastUsedAt: new Date(),
        },
        { where: { id: session.id, refreshToken: session.refreshToken } }
      );
      if (rotated === 1) {
        return { accessToken: generateAccessToken(user, session.sid), refreshToken: newRefreshToken };
      }
      // Thua cuộc đua: một request khác vừa xoay. Token ta đưa giờ là `previous` → xét ân hạn bên dưới.
      const fresh = await UserSession.findOne({ where: { id: session.id } });
      if (!fresh) throw reject();
      return AuthService.acceptPreviousRefreshToken(refreshTokenInput, fresh, user, reject);
    }

    return AuthService.acceptPreviousRefreshToken(refreshTokenInput, session, user, reject);
  }

  /**
   * Ân hạn: token ngay trước lần xoay gần nhất của phiên còn được đổi lấy access token mới trong REFRESH_GRACE_MS.
   * Chỉ cấp access token, KHÔNG xoay tiếp và KHÔNG trả refresh token — bên thắng cuộc đã giữ token mới trong
   * localStorage dùng chung của trình duyệt; quá ân hạn hoặc không khớp thì 401.
   */
  static acceptPreviousRefreshToken(refreshTokenInput, session, user, reject) {
    const withinGrace = session.previousRefreshExpiresAt && new Date(session.previousRefreshExpiresAt).getTime() > Date.now();
    if (withinGrace && refreshTokenMatches(refreshTokenInput, session.previousRefreshToken)) {
      return { accessToken: generateAccessToken(user, session.sid) };
    }
    throw reject();
  }

  static async getProfile(userId) {
    const user = await User.findByPk(userId, {
      attributes: { exclude: ["passwordHash", "refreshToken", "previousRefreshToken", "previousRefreshExpiresAt", "tokenVersion"] },
      include: [
        { model: Role, as: "role", attributes: ["id", "name", "description"] },
        {
          model: Employee,
          as: "employee",
          include: [{ model: Branch, as: "branch", attributes: ["id", "name", "code"] }],
        },
        { model: Customer, as: "customer" },
      ],
    });

    if (!user) {
      const error = new Error("Người dùng không tồn tại.");
      error.statusCode = 404;
      throw error;
    }

    // Hồ sơ của tài khoản đăng ký trùng số với một hồ sơ tại quầy chưa gộp thì
    // chưa mang số/email — hiện của tài khoản thay vào (xem register).
    CustomerService.withAccountContact(user.customer, user);

    return user;
  }

  /**
   * Đăng xuất MỘT thiết bị: xoá phiên của nó, nên access + refresh token của thiết bị đó mất hiệu lực ngay (R4) mà
   * các thiết bị khác không bị ảnh hưởng. Access token cũ không có `sid` (cấp trước khi nâng cấp) thì không có phiên
   * nào để xoá — refresh token tương ứng đã không còn dùng được.
   */
  static async logout(userId, sid = null) {
    if (sid) await UserSession.destroy({ where: { userId, sid } });
    return { message: 'Đăng xuất thành công.' };
  }

  /** Danh sách thiết bị đang đăng nhập của CHÍNH người dùng (mới dùng gần nhất trước). Không bao giờ trả token/hash. */
  static async listSessions(userId, currentSid = null) {
    const rows = await UserSession.findAll({
      where: { userId },
      attributes: ['id', 'sid', 'userAgent', 'ip', 'createdAt', 'lastUsedAt'],
      order: [['lastUsedAt', 'DESC'], ['id', 'DESC']],
    });
    return rows.map((row) => ({
      id: row.id,
      device: describeDevice(row.userAgent),
      ip: maskIp(row.ip),
      createdAt: row.createdAt,
      lastUsedAt: row.lastUsedAt,
      current: Boolean(currentSid) && row.sid === currentSid,
    }));
  }

  /** Đăng xuất một thiết bị theo id. Phiên của người khác hoặc không tồn tại → 404 (không phân biệt, tránh dò id). */
  static async revokeSession(userId, sessionId) {
    const destroyed = await UserSession.destroy({ where: { id: sessionId, userId } });
    if (!destroyed) {
      const error = new Error('Không tìm thấy thiết bị đăng nhập.');
      error.statusCode = 404;
      throw error;
    }
    return { revoked: 1 };
  }

  /** Đăng xuất mọi thiết bị trừ thiết bị đang dùng. Token không có `sid` thì không có "thiết bị này" để giữ → từ chối. */
  static async revokeOtherSessions(userId, currentSid) {
    if (!currentSid) {
      const error = new Error('Phiên hiện tại không xác định được, hãy đăng nhập lại.');
      error.statusCode = 400;
      throw error;
    }
    const revoked = await UserSession.destroy({ where: { userId, sid: { [Op.ne]: currentSid } } });
    return { revoked };
  }

  static async changePassword(userId, { oldPassword, newPassword }, meta = {}) {
    // Kèm role để access token mới mang đúng `role` như khi đăng nhập.
    const user = await User.scope("withSecrets").findByPk(userId, {
      include: [{ model: Role, as: "role" }],
    });
    if (!user) {
      const error = new Error("Người dùng không tồn tại.");
      error.statusCode = 404;
      throw error;
    }
    // Bản demo công khai: tài khoản in trên trang đăng nhập dùng chung cho mọi
    // người xem — đổi được mật khẩu là khoá người xem sau ra ngoài.
    assertNotLockedDemoAccount(user);

    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isMatch) {
      const error = new Error("Mật khẩu hiện tại không chính xác.");
      error.statusCode = 400;
      throw error;
    }

    // R2: lớp thứ hai sau validator (đã biết user nên kiểm được "trùng SĐT/email/tên"). Đổi sang chính mật khẩu
    // hiện tại không thêm rủi ro mới nên không kiểm lại.
    if (newPassword !== oldPassword) {
      assertPassword(newPassword, { phone: user.phone, email: user.email, fullName: user.fullName });
    }

    // Đổi mật khẩu phải thu hồi MỌI phiên cũ (R1, báo cáo 33) — xoá cả các thiết bị khác — rồi mở một phiên mới cho
    // thiết bị đang đổi (giao diện hứa "vẫn giữ nguyên phiên đăng nhập này").
    //
    // Update trực tiếp, không qua `user.save()`: model có `version: true`, save() ném OptimisticLockError (→ 500)
    // khi chạm một lần đăng nhập/refresh đồng thời.
    //
    // R4: đồng thời tăng token_version — access token của các thiết bị khác (còn hạn ≤ 15 phút) mất hiệu lực
    // NGAY; thiết bị đang đổi nhận access token mang version mới nên không bị ảnh hưởng.
    const nextVersion = (Number(user.tokenVersion) || 0) + 1;
    const tokenSubject = { id: user.id, email: user.email, role: user.role, tokenVersion: nextVersion };
    await User.update(
      { passwordHash: await bcrypt.hash(newPassword, 10), tokenVersion: nextVersion },
      { where: { id: user.id } }
    );
    await UserSession.destroy({ where: { userId: user.id } });
    const { sid, refreshToken } = await AuthService.createSession(user, meta);
    const accessToken = generateAccessToken(tokenSubject, sid);

    return { message: "Đổi mật khẩu thành công.", accessToken, refreshToken };
  }

  static async forgotPassword(email) {
    // Trả cùng một thông điệp dù email có tồn tại hay không, tránh lộ danh sách email
    const genericMessage =
      "Nếu email tồn tại trong hệ thống, link đặt lại mật khẩu đã được gửi tới hộp thư của bạn.";

    // Cần passwordHash: reset token được ký bằng secret gắn với mật khẩu hiện tại.
    const user = await User.scope("withSecrets").findOne({ where: { email } });
    if (!user || !user.isActive) {
      return { message: genericMessage };
    }

    const token = generateResetToken(user);
    // RENDER_EXTERNAL_URL do Render tự đặt — bản demo không phải khai FRONTEND_URL.
    const baseUrl = (process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173").replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

    // Lỗi gửi mail KHÔNG được vọt ra ngoài thành 5xx.
    //
    // Email không tồn tại thì hàm này đã return 200 ở trên; nếu email có thật
    // mà khâu gửi mail ném lỗi (chưa cấu hình SMTP, hoặc nhà cung cấp mail
    // chập chờn) thì client nhận 500. Chênh lệch 500-với-200 đó đủ để dò ra
    // email nào đã đăng ký — đúng thứ mà `genericMessage` ở trên được dựng ra
    // để giấu. Nuốt lỗi tại đây và vẫn trả cùng một thông điệp, sự cố gửi mail
    // ghi vào log máy chủ cho người vận hành.
    try {
      await sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      });
    } catch (err) {
      logger.error({ userId: user.id, errMessage: err.message }, 'Không gửi được email đặt lại mật khẩu');
    }

    return { message: genericMessage };
  }

  static async resetPassword({ token, newPassword }) {
    const invalidTokenError = () => {
      const error = new Error("Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
      error.statusCode = 400;
      return error;
    };

    const decoded = decodeResetToken(token);
    if (!decoded || !decoded.id || decoded.type !== "password_reset") {
      throw invalidTokenError();
    }

    const user = await User.scope("withSecrets").findByPk(decoded.id);
    if (!user || !user.isActive) {
      throw invalidTokenError();
    }

    try {
      verifyResetToken(token, user);
    } catch (err) {
      throw invalidTokenError();
    }
    assertNotLockedDemoAccount(user);
    // R2: validator chưa biết user (token được giải ở đây) nên phần "trùng SĐT/email/tên" kiểm tại đây.
    assertPassword(newPassword, { phone: user.phone, email: user.email, fullName: user.fullName });

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.tokenVersion = (Number(user.tokenVersion) || 0) + 1; // R4: access token đang lưu mất hiệu lực ngay
    await user.save();
    await UserSession.destroy({ where: { userId: user.id } }); // đăng xuất mọi thiết bị

    return { message: "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại." };
  }

  /**
   * Khách tự đăng ký bằng số điện thoại.
   *
   * Tài khoản luôn nhận một hồ sơ khách hàng mới. Số đã có hồ sơ tại quầy thì
   * hồ sơ đó KHÔNG được gắn tự động — lý do ở ngay chỗ tạo hồ sơ bên dưới.
   */
  static async register({ fullName, phone, email = null, password }, meta = {}) {
    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      const error = new Error("Số điện thoại không hợp lệ.");
      error.statusCode = 400;
      throw error;
    }

    const normalizedEmail = email ? String(email).trim().toLowerCase() : null;

    const transaction = await sequelize.transaction();
    try {
      const takenPhone = await User.findOne({
        where: { phone: normalizedPhone },
        transaction,
      });
      if (takenPhone) {
        const error = new Error(
          "Số điện thoại này đã có tài khoản. Bạn hãy đăng nhập hoặc dùng chức năng quên mật khẩu."
        );
        error.statusCode = 409;
        throw error;
      }

      if (normalizedEmail) {
        const takenEmail = await User.findOne({
          where: { email: normalizedEmail },
          transaction,
        });
        if (takenEmail) {
          const error = new Error("Email này đã được dùng cho tài khoản khác.");
          error.statusCode = 409;
          throw error;
        }
      }

      const customerRole = await Role.findOne({
        where: { name: "customer" },
        transaction,
      });
      if (!customerRole) {
        const error = new Error("Hệ thống chưa cấu hình vai trò khách hàng.");
        error.statusCode = 500;
        throw error;
      }

      const user = await User.create(
        {
          roleId: customerRole.id,
          email: normalizedEmail,
          phone: normalizedPhone,
          passwordHash: await bcrypt.hash(password, 10),
          fullName: String(fullName).trim(),
          isActive: true,
        },
        { transaction }
      );

      // Không tự gắn hồ sơ tại quầy cùng số vào tài khoản mới: hệ thống chưa
      // xác minh được người đăng ký có đúng là chủ số không. Gắn luôn là trao
      // lịch sử chơi, tổng chi tiêu và mọi buổi quầy nhập số đó về sau cho bất
      // kỳ ai biết số. Hồ sơ cũ để nguyên; nhân viên xác minh rồi gộp tại quầy
      // (CustomerService.mergeIntoAccount).
      //
      // customers.phone là unique, nên hồ sơ của tài khoản chỉ mang số khi chưa
      // hồ sơ đang hoạt động nào giữ số đó. Số chỉ còn nằm trên hồ sơ đã xoá thì
      // nhả ra cho tài khoản mới (DATA-01). Response giống hệt nhau trong mọi
      // trường hợp — đăng ký không trả lời được câu "số này từng ra quầy chưa".
      const phoneHeld = await Customer.findOne({
        where: { phone: normalizedPhone },
        transaction,
      });
      if (!phoneHeld) {
        await CustomerService.releaseDeletedPhoneHolder(normalizedPhone, { transaction });
      }

      const customer = await Customer.create(
        {
          userId: user.id,
          fullName: String(fullName).trim(),
          phone: phoneHeld ? null : normalizedPhone,
          email: normalizedEmail,
        },
        { transaction }
      );

      await transaction.commit();

      const { sid, refreshToken } = await AuthService.createSession(user, meta);
      const accessToken = generateAccessToken(user, sid);

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          role: customerRole.name,
        },
        customerId: customer.id,
        accessToken,
        refreshToken,
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}

module.exports = AuthService;

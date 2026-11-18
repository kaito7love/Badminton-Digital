const { verifyAccessToken } = require('../utils/jwt');
const { User, UserSession, Role, Employee, Customer } = require('../models');

/**
 * Biến thể của authMiddleware.js dành riêng cho kết nối SSE — EventSource
 * của trình duyệt không set được header Authorization tuỳ ý, nên access
 * token phải truyền qua query string (?token=...). Không sửa
 * authMiddleware.js gốc để tránh ảnh hưởng mọi route JSON khác — chỉ route
 * /realtime/stream dùng bản này. Vẫn chấp nhận header Authorization nếu có
 * (gọi thử bằng Postman/curl không cần query).
 */
const sseAuthMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const token = headerToken || req.query.token;

    if (!token) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Không tìm thấy Access Token xác thực.',
        errors: null
      });
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Access Token không hợp lệ hoặc đã hết hạn.',
        errors: null
      });
    }

    const user = await User.findByPk(decoded.id, {
      include: [
        { model: Role, as: 'role' },
        { model: Employee, as: 'employee' },
        { model: Customer, as: 'customer' }
      ]
    });

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Tài khoản không tồn tại hoặc đã bị khóa.',
        errors: null
      });
    }

    // R4: access token phát trước lần logout/đổi mật khẩu gần nhất đã bị thu hồi. Token cũ chưa có `tv` coi như 0.
    if ((Number(decoded.tv) || 0) !== (Number(user.tokenVersion) || 0)) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại.',
        errors: null
      });
    }

    // B2: access token mang `sid` của thiết bị — phiên đã bị xoá (đăng xuất thiết bị đó, đổi/đặt lại mật khẩu, bị dọn)
    // thì token mất hiệu lực ngay. Token cấp trước khi nâng cấp không có `sid`: chỉ còn kiểm `tv` như cũ.
    if (decoded.sid) {
      const alive = await UserSession.count({ where: { sid: decoded.sid, userId: user.id } });
      if (!alive) {
        return res.status(401).json({
          success: false,
          data: null,
          message: 'Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại.',
          errors: null
        });
      }
      req.sessionId = decoded.sid;
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = sseAuthMiddleware;

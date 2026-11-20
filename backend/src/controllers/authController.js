const AuthService = require('../services/AuthService');
const authAudit = require('../utils/authAudit');
const { decodeResetToken } = require('../utils/jwt');

class AuthController {
  static async register(req, res, next) {
    try {
      const { fullName, phone, email, password } = req.body;
      const result = await AuthService.register({ fullName, phone, email, password }, { userAgent: req.get('user-agent'), ip: req.ip });

      res.status(201).json({
        success: true,
        data: result,
        message: 'Tạo tài khoản thành công.',
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async login(req, res, next) {
    try {
      const { identifier, email, password } = req.body;
      const meta = { userAgent: req.get('user-agent'), ip: req.ip };
      let result;
      try {
        result = await AuthService.login({ identifier, email, password }, meta);
      } catch (error) {
        await authAudit.loginFailed(req, identifier || email, error);
        throw error;
      }
      await authAudit.loginSucceeded(req, result.user);

      res.status(200).json({
        success: true,
        data: result,
        message: 'Đăng nhập thành công.',
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async refreshToken(req, res, next) {
    try {
      const { refreshToken } = req.body;
      const result = await AuthService.refreshAccessToken(refreshToken);

      res.status(200).json({
        success: true,
        data: result,
        message: 'Cấp lại Access Token thành công.',
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async getProfile(req, res, next) {
    try {
      const user = await AuthService.getProfile(req.user.id);

      res.status(200).json({
        success: true,
        data: user,
        message: 'Lấy thông tin người dùng thành công.',
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async logout(req, res, next) {
    try {
      await AuthService.logout(req.user.id, req.sessionId);
      await authAudit.simple(req, 'auth.logout');
      res.status(200).json({
        success: true,
        data: null,
        message: 'Đăng xuất thành công.',
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async listSessions(req, res, next) {
    try {
      const data = await AuthService.listSessions(req.user.id, req.sessionId);
      res.status(200).json({ success: true, data, message: 'OK', errors: null });
    } catch (error) {
      next(error);
    }
  }

  static async revokeSession(req, res, next) {
    try {
      const data = await AuthService.revokeSession(req.user.id, Number(req.params.id));
      await authAudit.simple(req, 'auth.session_revoked', req.user.id, { revoked: data.revoked });
      res.status(200).json({ success: true, data, message: 'Đã đăng xuất thiết bị.', errors: null });
    } catch (error) {
      next(error);
    }
  }

  static async revokeOtherSessions(req, res, next) {
    try {
      const data = await AuthService.revokeOtherSessions(req.user.id, req.sessionId);
      if (data.revoked) await authAudit.simple(req, 'auth.session_revoked', req.user.id, { revoked: data.revoked, others: true });
      res.status(200).json({ success: true, data, message: 'Đã đăng xuất các thiết bị khác.', errors: null });
    } catch (error) {
      next(error);
    }
  }

  static async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      const result = await AuthService.forgotPassword(email);
      // Không ghi email (tránh lộ/ghi dữ liệu người lạ); chỉ ghi rằng có yêu cầu, kèm IP/thiết bị qua bối cảnh request.
      await authAudit.simple({ requestId: req.requestId }, 'auth.password_reset_requested', null);

      res.status(200).json({
        success: true,
        data: null,
        message: result.message,
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async resetPassword(req, res, next) {
    try {
      const { token, newPassword } = req.body;
      const result = await AuthService.resetPassword({ token, newPassword });
      await authAudit.simple({ requestId: req.requestId }, 'auth.password_reset_completed', decodeResetToken(token)?.id || null);

      res.status(200).json({
        success: true,
        data: null,
        message: result.message,
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }

  static async changePassword(req, res, next) {
    try {
      const { oldPassword, newPassword } = req.body;
      const result = await AuthService.changePassword(req.user.id, { oldPassword, newPassword }, { userAgent: req.get('user-agent'), ip: req.ip });
      await authAudit.simple(req, 'auth.password_changed', req.user.id);

      // Cặp token mới cho thiết bị đang đổi; refresh token của các thiết bị khác đã bị thu hồi.
      res.status(200).json({
        success: true,
        data: { accessToken: result.accessToken, refreshToken: result.refreshToken },
        message: result.message,
        errors: null
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AuthController;

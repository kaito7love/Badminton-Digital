const AuthService = require('../services/AuthService');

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
      const result = await AuthService.login({ identifier, email, password }, { userAgent: req.get('user-agent'), ip: req.ip });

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

  static async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      const result = await AuthService.forgotPassword(email);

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

const { DataTypes } = require('sequelize');

// Một dòng = một thiết bị/trình duyệt đang đăng nhập (kế hoạch 50, B2). Refresh token của từng thiết bị xoay vòng
// RIÊNG trên dòng của nó, nên đăng nhập thêm thiết bị không còn làm thiết bị khác mất phiên.
module.exports = (sequelize) => sequelize.define('UserSession', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  // Mã công khai nằm trong refresh/access token (claim `sid`) — không đoán được, khác khoá chính.
  sid: { type: DataTypes.STRING(36), allowNull: false, unique: true },
  userId: { type: DataTypes.INTEGER, allowNull: false, field: 'user_id' },
  // Chỉ lưu sha256 của refresh token (xem hashRefreshToken trong utils/jwt.js).
  refreshToken: { type: DataTypes.STRING(64), allowNull: true, field: 'refresh_token' },
  previousRefreshToken: { type: DataTypes.STRING(64), allowNull: true, field: 'previous_refresh_token' },
  previousRefreshExpiresAt: { type: DataTypes.DATE, allowNull: true, field: 'previous_refresh_expires_at' },
  userAgent: { type: DataTypes.STRING(255), allowNull: true, field: 'user_agent' },
  ip: { type: DataTypes.STRING(64), allowNull: true },
  lastUsedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'last_used_at' }
}, {
  tableName: 'user_sessions',
  timestamps: true,
  underscored: true
});

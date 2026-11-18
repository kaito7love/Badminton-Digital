'use strict';

// Kế hoạch 50, B2 — mỗi thiết bị một phiên (refresh token riêng). Cột `users.refresh_token`/`previous_refresh_*`
// không còn được ghi nữa nhưng GIỮ LẠI (không phá dữ liệu); gỡ ở một migration sau khi bản này đã chạy ổn.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('user_sessions', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      sid: { type: Sequelize.STRING(36), allowNull: false, unique: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE'
      },
      refresh_token: { type: Sequelize.STRING(64), allowNull: true },
      previous_refresh_token: { type: Sequelize.STRING(64), allowNull: true },
      previous_refresh_expires_at: { type: Sequelize.DATE, allowNull: true },
      user_agent: { type: Sequelize.STRING(255), allowNull: true },
      ip: { type: Sequelize.STRING(64), allowNull: true },
      last_used_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('user_sessions', ['user_id', 'last_used_at'], { name: 'idx_user_sessions_user_used' });
    await queryInterface.addIndex('user_sessions', ['last_used_at'], { name: 'idx_user_sessions_used' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('user_sessions');
  }
};

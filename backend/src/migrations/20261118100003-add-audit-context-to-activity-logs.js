'use strict';

// Kế hoạch 44, phần A — nhật ký kiểm toán trả lời được "từ máy nào, thành công hay thất bại, ở đâu".
// Cột cho phép NULL nên dòng cũ giữ nguyên; chỉ mục phục vụ trang /audit (lọc theo thời gian, người, hành động).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('activity_logs', 'ip', { type: Sequelize.STRING(45), allowNull: true });
    await queryInterface.addColumn('activity_logs', 'user_agent', { type: Sequelize.STRING(255), allowNull: true });
    await queryInterface.addColumn('activity_logs', 'outcome', {
      type: Sequelize.ENUM('success', 'failure'),
      allowNull: false,
      defaultValue: 'success'
    });
    await queryInterface.addIndex('activity_logs', ['created_at'], { name: 'idx_activity_logs_created' });
    await queryInterface.addIndex('activity_logs', ['user_id', 'created_at'], { name: 'idx_activity_logs_user_created' });
    await queryInterface.addIndex('activity_logs', ['action', 'created_at'], { name: 'idx_activity_logs_action_created' });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('activity_logs', 'idx_activity_logs_action_created');
    await queryInterface.removeIndex('activity_logs', 'idx_activity_logs_user_created');
    await queryInterface.removeIndex('activity_logs', 'idx_activity_logs_created');
    await queryInterface.removeColumn('activity_logs', 'outcome');
    await queryInterface.removeColumn('activity_logs', 'user_agent');
    await queryInterface.removeColumn('activity_logs', 'ip');
  }
};

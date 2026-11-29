'use strict';

// Kế hoạch 44, phần B — mốc "đã xem" của chuông thông báo nhân sự: id dòng nhật ký mới nhất người này đã đọc.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'notifications_seen_log_id', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('users', 'notifications_seen_log_id');
  }
};

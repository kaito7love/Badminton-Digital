'use strict';

// Kế hoạch 51 — nhắc lịch: đánh dấu lịch đã được nhắc để vòng quét không nhắc hai lần.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('bookings', 'reminder_sent_at', { type: Sequelize.DATE, allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('bookings', 'reminder_sent_at');
  }
};

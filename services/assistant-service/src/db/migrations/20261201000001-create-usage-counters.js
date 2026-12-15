'use strict';

// Kế hoạch 77 (Q3): bộ đếm lượt của trợ lý. KHÔNG lưu nội dung hội thoại — chỉ đếm.
//  - usage_daily: mỗi ngày (giờ VN) một dòng: số lần gọi model, số tin nhắn, token vào/ra.
//  - usage_user: mỗi người dùng mỗi ngày một dòng: số tin nhắn (trần theo người).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('usage_daily', {
      day: { type: Sequelize.DATEONLY, primaryKey: true },
      model_calls: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      messages: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      input_tokens: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
      output_tokens: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.createTable('usage_user', {
      day: { type: Sequelize.DATEONLY, primaryKey: true },
      user_id: { type: Sequelize.INTEGER.UNSIGNED, primaryKey: true },
      messages: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('usage_user');
    await queryInterface.dropTable('usage_daily');
  }
};

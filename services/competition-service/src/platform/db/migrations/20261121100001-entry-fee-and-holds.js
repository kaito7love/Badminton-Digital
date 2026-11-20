'use strict';

// Kế hoạch 59 (giai đoạn D, D1): lệ phí đăng ký online + giữ chỗ có hạn.
//  - `entry_fee` (VND mỗi người, số nguyên >= 0; 0 = miễn phí, hành vi y như trước) trên giải và buổi giao lưu;
//  - `registration_holds`: chỗ đang giữ chờ thanh toán (một dòng cho cả cặp đôi). Dòng này chiếm chỗ cho tới `expires_at`;
//    khi tiền về thì app chính gọi xác nhận → tạo đăng ký thật. Service KHÔNG biết tiền, chỉ biết "đã giữ / đã xác nhận".
//  Bảng riêng (không thêm trạng thái vào tournament_entries / session_signups) để mọi truy vấn đăng ký cũ giữ nguyên nghĩa.

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tournaments', 'entry_fee', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
    await queryInterface.addColumn('play_sessions', 'entry_fee', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });

    await queryInterface.createTable('registration_holds', {
      id: { type: Sequelize.CHAR(36), primaryKey: true },
      tenant_id: { type: Sequelize.STRING(64), allowNull: false },
      kind: { type: Sequelize.ENUM('tournament', 'session'), allowNull: false },
      target_id: { type: Sequelize.CHAR(36), allowNull: false },
      player_id: { type: Sequelize.CHAR(36), allowNull: false },
      partner_player_id: { type: Sequelize.CHAR(36), allowNull: true },
      seats: { type: Sequelize.INTEGER, allowNull: false },
      amount: { type: Sequelize.INTEGER, allowNull: false },
      status: { type: Sequelize.ENUM('held', 'confirmed', 'released', 'expired'), allowNull: false, defaultValue: 'held' },
      expires_at: { type: Sequelize.DATE(3), allowNull: false },
      resolved_at: { type: Sequelize.DATE(3), allowNull: true },
      requested_by_ref: { type: Sequelize.STRING(128), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('registration_holds', ['kind', 'target_id', 'status'], { name: 'ix_hold_target' });
    await queryInterface.addIndex('registration_holds', ['status', 'expires_at'], { name: 'ix_hold_expiry' });
    await queryInterface.addIndex('registration_holds', ['tenant_id', 'player_id', 'status'], { name: 'ix_hold_player' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('registration_holds');
    await queryInterface.removeColumn('play_sessions', 'entry_fee');
    await queryInterface.removeColumn('tournaments', 'entry_fee');
  }
};

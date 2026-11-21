'use strict';

// Lệ phí đăng ký thi đấu thu online (kế hoạch 59, D2). Một dòng = một giữ chỗ ở competition-service chờ khách trả qua VNPay.
// Tiền sống ở đây (hoá đơn + giao dịch như đơn online); service thi đấu chỉ biết "giữ chỗ / đã xác nhận".
//  pending → paid (tiền về, chưa xác nhận chỗ) → confirmed | paid_unconfirmed (xác nhận thất bại: cần hoàn tiền thủ công)
//  pending → expired (quá hạn) | cancelled (khách bỏ)
module.exports = {
  async up(queryInterface, Sequelize) {
    // Hoá đơn lệ phí không thuộc phiên sân cũng không thuộc đơn bán lẻ: nới ràng buộc "đúng một nguồn" thành "một nguồn, hoặc là hoá đơn lệ phí".
    await queryInterface.addColumn('invoices', 'is_competition_fee', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await queryInterface.sequelize.query('ALTER TABLE invoices DROP CONSTRAINT chk_invoices_one_source');
    await queryInterface.sequelize.query(`
      ALTER TABLE invoices
      ADD CONSTRAINT chk_invoices_one_source
      CHECK (
        (is_competition_fee = 0 AND ((session_id IS NOT NULL AND sales_order_id IS NULL) OR (session_id IS NULL AND sales_order_id IS NOT NULL)))
        OR (is_competition_fee = 1 AND session_id IS NULL AND sales_order_id IS NULL)
      )
    `);
    await queryInterface.createTable('competition_fee_payments', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      customer_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'customers', key: 'id' } },
      branch_id: { type: Sequelize.INTEGER, allowNull: false },
      kind: { type: Sequelize.ENUM('tournament', 'session'), allowNull: false },
      target_id: { type: Sequelize.CHAR(36), allowNull: false },
      target_name: { type: Sequelize.STRING(160), allowNull: false },
      hold_id: { type: Sequelize.CHAR(36), allowNull: false, unique: true },
      seats: { type: Sequelize.INTEGER, allowNull: false },
      amount: { type: Sequelize.INTEGER, allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'paid', 'confirmed', 'paid_unconfirmed', 'expired', 'cancelled'), allowNull: false, defaultValue: 'pending' },
      invoice_id: { type: Sequelize.INTEGER, allowNull: false, unique: true, references: { model: 'invoices', key: 'id' } },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      paid_at: { type: Sequelize.DATE, allowNull: true },
      confirmed_at: { type: Sequelize.DATE, allowNull: true },
      confirm_attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      last_error: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('competition_fee_payments', ['status', 'expires_at'], { name: 'idx_comp_fee_status_expiry' });
    await queryInterface.addIndex('competition_fee_payments', ['customer_id', 'kind', 'target_id', 'status'], { name: 'idx_comp_fee_customer_target' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('competition_fee_payments');
    await queryInterface.sequelize.query('ALTER TABLE invoices DROP CONSTRAINT chk_invoices_one_source');
    await queryInterface.removeColumn('invoices', 'is_competition_fee');
    await queryInterface.sequelize.query(`
      ALTER TABLE invoices
      ADD CONSTRAINT chk_invoices_one_source
      CHECK ((session_id IS NOT NULL AND sales_order_id IS NULL) OR (session_id IS NULL AND sales_order_id IS NOT NULL))
    `);
  }
};

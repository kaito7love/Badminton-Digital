const { DataTypes } = require('sequelize');

// Lệ phí đăng ký thi đấu thu online (kế hoạch 59, migration 20261121100001).
module.exports = (sequelize) => sequelize.define('CompetitionFeePayment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  customerId: { type: DataTypes.INTEGER, allowNull: false, field: 'customer_id' },
  branchId: { type: DataTypes.INTEGER, allowNull: false, field: 'branch_id' },
  kind: { type: DataTypes.ENUM('tournament', 'session'), allowNull: false },
  targetId: { type: DataTypes.CHAR(36), allowNull: false, field: 'target_id' },
  targetName: { type: DataTypes.STRING(160), allowNull: false, field: 'target_name' },
  holdId: { type: DataTypes.CHAR(36), allowNull: false, unique: true, field: 'hold_id' },
  seats: { type: DataTypes.INTEGER, allowNull: false },
  amount: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'paid', 'confirmed', 'paid_unconfirmed', 'expired', 'cancelled'), allowNull: false, defaultValue: 'pending' },
  invoiceId: { type: DataTypes.INTEGER, allowNull: false, unique: true, field: 'invoice_id' },
  expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
  paidAt: { type: DataTypes.DATE, allowNull: true, field: 'paid_at' },
  confirmedAt: { type: DataTypes.DATE, allowNull: true, field: 'confirmed_at' },
  confirmAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'confirm_attempts' },
  lastError: { type: DataTypes.STRING(255), allowNull: true, field: 'last_error' }
}, {
  tableName: 'competition_fee_payments',
  timestamps: true,
  underscored: true
});

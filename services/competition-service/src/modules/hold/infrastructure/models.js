const { DataTypes } = require('sequelize');
const { newId } = require('../../../platform/db/ids');

const defineHoldModels = (sequelize) => {
  const RegistrationHold = sequelize.define(
    'RegistrationHold',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: () => newId() },
      tenantId: { type: DataTypes.STRING(64), allowNull: false },
      kind: { type: DataTypes.ENUM('tournament', 'session'), allowNull: false },
      targetId: { type: DataTypes.CHAR(36), allowNull: false },
      playerId: { type: DataTypes.CHAR(36), allowNull: false },
      partnerPlayerId: { type: DataTypes.CHAR(36), allowNull: true },
      // Số chỗ chiếm (1 người, hoặc 2 với cặp đôi).
      seats: { type: DataTypes.INTEGER, allowNull: false },
      // Tổng tiền (VND) = số người × lệ phí lúc giữ; app chính dùng để lập hoá đơn, service không thu tiền.
      amount: { type: DataTypes.INTEGER, allowNull: false },
      status: { type: DataTypes.ENUM('held', 'confirmed', 'released', 'expired'), allowNull: false, defaultValue: 'held' },
      expiresAt: { type: DataTypes.DATE(3), allowNull: false },
      resolvedAt: { type: DataTypes.DATE(3), allowNull: true },
      requestedByRef: { type: DataTypes.STRING(128), allowNull: false }
    },
    { tableName: 'registration_holds', underscored: true }
  );
  return { RegistrationHold };
};

module.exports = { defineHoldModels };

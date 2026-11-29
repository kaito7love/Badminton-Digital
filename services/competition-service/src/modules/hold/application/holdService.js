const { Op } = require('sequelize');
const { AppError, notFound, conflict } = require('../../../platform/http/errors');

// Giữ chỗ chờ thanh toán (kế hoạch 59, D1). Service thi đấu KHÔNG biết tiền: chỉ biết một chỗ đang được giữ cho tới `expiresAt`,
// rồi hoặc được app chính XÁC NHẬN (tiền đã về) → tạo đăng ký thật, hoặc bị nhả (huỷ / hết hạn).
//  - chỗ giữ tính vào sức chứa của giải / buổi cho tới hạn;
//  - xác nhận idempotent: gọi lại sau khi đã xác nhận trả đúng kết quả cũ, không tạo thêm đăng ký;
//  - xác nhận SAU hạn (IPN tới trễ) vẫn được nếu còn chỗ — hết chỗ → `no_seat`, app chính chuyển sang hoàn tiền thủ công;
//  - tạo đăng ký thật do module tournament / session làm (đăng ký resolver theo `kind`), module này không biết luật của chúng.

const OUTCOME = { CONFIRMED: 'confirmed', ALREADY: 'already_confirmed', LATE: 'late_confirmed', NO_SEAT: 'no_seat' };

const createHoldService = ({ models, sequelize, platform, ttlMinutes }) => {
  const { RegistrationHold } = models;
  const { audit } = platform;
  const resolvers = new Map();

  const registerResolver = (kind, resolver) => resolvers.set(kind, resolver);
  const resolverOf = (kind) => {
    const r = resolvers.get(kind);
    if (!r) throw new Error(`Chưa đăng ký resolver giữ chỗ cho ${kind}`);
    return r;
  };

  const view = (h) => ({
    id: h.id,
    kind: h.kind,
    targetId: h.targetId,
    playerId: h.playerId,
    partnerPlayerId: h.partnerPlayerId ?? null,
    seats: h.seats,
    amount: h.amount,
    status: h.status,
    expiresAt: new Date(h.expiresAt).toISOString()
  });

  const isLive = (h, now) => h.status === 'held' && new Date(h.expiresAt) > now;

  /** Số chỗ đang bị giữ (chưa hết hạn) của một giải / buổi. */
  const seatsHeld = async (kind, targetId, { transaction, now = new Date() } = {}) =>
    Number((await RegistrationHold.sum('seats', { where: { kind, targetId, status: 'held', expiresAt: { [Op.gt]: now } }, transaction })) || 0);

  /** Số chỗ đang giữ của nhiều giải / buổi (cho danh sách công khai). */
  const seatsHeldMany = async (kind, ids, { now = new Date() } = {}) => {
    const out = new Map(ids.map((id) => [id, 0]));
    if (!ids.length) return out;
    const rows = await RegistrationHold.findAll({ where: { kind, targetId: ids, status: 'held', expiresAt: { [Op.gt]: now } }, attributes: ['targetId', 'seats'], raw: true });
    for (const r of rows) out.set(r.targetId, out.get(r.targetId) + Number(r.seats));
    return out;
  };

  /** Giữ chỗ còn hiệu lực của một người (là người đăng ký hoặc đồng đội) trên giải / buổi. */
  const findLive = async (kind, targetId, playerIds, { transaction, now = new Date() } = {}) =>
    RegistrationHold.findOne({
      where: {
        kind, targetId, status: 'held', expiresAt: { [Op.gt]: now },
        [Op.or]: [{ playerId: playerIds }, { partnerPlayerId: playerIds }]
      },
      transaction
    });

  const create = async (transaction, { tenant, kind, targetId, playerId, partnerPlayerId = null, seats, amount, byRef, now = new Date() }) =>
    RegistrationHold.create(
      { tenantId: tenant, kind, targetId, playerId, partnerPlayerId, seats, amount, status: 'held', expiresAt: new Date(now.getTime() + ttlMinutes * 60000), requestedByRef: byRef },
      { transaction }
    );

  const resolve = async (transaction, hold, status, now = new Date()) => {
    await hold.update({ status, resolvedAt: now }, { transaction });
    return hold;
  };

  const load = async (transaction, tenant, id) => {
    const h = await RegistrationHold.findOne({ where: { id, tenantId: tenant }, transaction, lock: transaction.LOCK.UPDATE });
    if (!h) throw notFound('Không tìm thấy giữ chỗ');
    return h;
  };

  /** Chủ động nhả (khách bỏ, hoặc app chính báo thanh toán thất bại). Idempotent với giữ chỗ đã nhả / hết hạn. */
  const releaseTx = async (transaction, { auth, id, requestId, reason = 'released' }) => {
    {
      const h = await load(transaction, auth.tenant, id);
      if (h.status === 'confirmed') throw conflict('HOLD_CONFIRMED', 'Giữ chỗ này đã được xác nhận — không nhả được, hãy rút đăng ký');
      if (h.status === 'held') {
        await resolve(transaction, h, 'released');
        await resolverOf(h.kind).onFreed(transaction, h);
        await audit.record(transaction, {
          tenant: auth.tenant, actorRef: auth.sub, action: 'hold.released', targetType: h.kind, targetId: h.targetId, after: { holdId: h.id, reason }, requestId
        });
      }
      return view(h);
    }
  };

  /** `transaction`: chạy trong giao dịch của người gọi (đã giữ khoá giải / buổi — mở giao dịch thứ hai sẽ tự khoá chết). */
  const release = async (args) => (args.transaction ? releaseTx(args.transaction, args) : sequelize.transaction((transaction) => releaseTx(transaction, args)));

  /** Tiền đã về → biến giữ chỗ thành đăng ký thật. Trả { hold, outcome }; không ném lỗi khi hết chỗ để trạng thái `expired` được lưu. */
  const confirm = async ({ auth, id, requestId, now = new Date() }) =>
    sequelize.transaction(async (transaction) => {
      const h = await load(transaction, auth.tenant, id);
      if (h.status === 'confirmed') return { hold: view(h), outcome: OUTCOME.ALREADY };
      if (h.status === 'released') throw conflict('HOLD_RELEASED', 'Giữ chỗ này đã được nhả');
      const late = !isLive(h, now);
      // Đánh dấu trước để phần đếm chỗ của lệnh đăng ký không tính lại chính giữ chỗ này.
      await resolve(transaction, h, 'confirmed', now);
      try {
        await resolverOf(h.kind).confirm(transaction, h, { requestId });
      } catch (err) {
        if (err instanceof AppError && err.code === 'EVENT_FULL') {
          await h.update({ status: 'expired', resolvedAt: now }, { transaction });
          return { hold: view(h), outcome: OUTCOME.NO_SEAT };
        }
        throw err;
      }
      await audit.record(transaction, {
        tenant: auth.tenant, actorRef: auth.sub, action: 'hold.confirmed', targetType: h.kind, targetId: h.targetId,
        after: { holdId: h.id, playerId: h.playerId, late }, requestId
      });
      return { hold: view(h), outcome: late ? OUTCOME.LATE : OUTCOME.CONFIRMED };
    });

  /** Quét giữ chỗ quá hạn: đánh dấu `expired`, nhả chỗ (module chủ đôn người chờ). Trả số dòng đã xử lý. */
  const expireDue = async (now = new Date()) => {
    const due = await RegistrationHold.findAll({ where: { status: 'held', expiresAt: { [Op.lte]: now } }, order: [['expiresAt', 'ASC']], limit: 200 });
    let done = 0;
    for (const row of due) {
      await sequelize.transaction(async (transaction) => {
        const h = await RegistrationHold.findOne({ where: { id: row.id, status: 'held' }, transaction, lock: transaction.LOCK.UPDATE });
        if (!h || new Date(h.expiresAt) > now) return;
        await resolve(transaction, h, 'expired', now);
        await resolverOf(h.kind).onFreed(transaction, h);
        await audit.record(transaction, {
          tenant: h.tenantId, actorRef: 'system', action: 'hold.expired', targetType: h.kind, targetId: h.targetId, after: { holdId: h.id, playerId: h.playerId }
        });
        done += 1;
      });
    }
    return done;
  };

  const get = async ({ auth, id }) => view(await RegistrationHold.findOne({ where: { id, tenantId: auth.tenant } }).then((h) => h || Promise.reject(notFound('Không tìm thấy giữ chỗ'))));

  return { registerResolver, seatsHeld, seatsHeldMany, findLive, create, release, confirm, expireDue, get, view, ttlMinutes, OUTCOME };
};

module.exports = { createHoldService, OUTCOME };

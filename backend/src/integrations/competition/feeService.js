const { Op } = require('sequelize');
const { randomUUID } = require('crypto');
const logger = require('../../utils/logger');
const { errorFields } = logger;
const { signServiceToken } = require('./serviceToken');
const { createCompetitionClient } = require('./client');

// Lệ phí đăng ký thi đấu thu online (kế hoạch 59, D2). Tiền sống Ở ĐÂY (hoá đơn + giao dịch VNPay như đơn online); competition-service
// chỉ biết "giữ chỗ" (module hold, scope hold:manage). Luồng:
//   khách đăng ký giải/buổi có phí → service giữ chỗ (15') → cổng gọi onHoldCreated: tạo hoá đơn + giao dịch + bản ghi phí, trả URL VNPay
//   → IPN (PaymentService.processVnpayIpn → processWebhook, đường duy nhất đổi trạng thái tiền) đánh dấu `paid` cùng giao dịch
//   → sau commit confirmByInvoice gọi POST /holds/:id/confirm → `confirmed` (đăng ký thật nằm ở service).
// Trường hợp xấu đã tính trước: tiền về mà không xác nhận được chỗ (hết hạn + hết chỗ, giữ chỗ đã nhả, giải đã huỷ) → `paid_unconfirmed`,
// ghi nhật ký kiểm toán, quầy thấy ở danh sách đối soát để HOÀN TIỀN THỦ CÔNG (hoàn qua cổng nằm ngoài phạm vi).

// Sau hạn giữ chỗ vẫn nhận tiền thêm chừng này: IPN của VNPay có thể tới trễ vài chục giây; service vẫn xác nhận trễ được nếu còn chỗ.
const GRACE_MS = 2 * 60 * 1000;
const MAX_CONFIRM_ATTEMPTS = 12; // ~1 giờ với nhịp quét 5 phút
// Mã lỗi 409 của service nghĩa là "chắc chắn không xác nhận được" (thử lại vô ích) → chuyển sang đối soát thủ công.
const FINAL_FAILURES = new Set(['HOLD_NO_SEAT', 'HOLD_RELEASED', 'INVALID_STATE', 'ALREADY_REGISTERED', 'NOT_FOUND', 'NOT_ELIGIBLE', 'NEEDS_ASSESSMENT']);

const httpError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (code) error.code = code;
  return error;
};

const branchIdFromOrganizer = (ref) => {
  const m = /^bd:branch:(\d+)$/.exec(String(ref || ''));
  return m ? Number(m[1]) : null;
};

const createFeeService = ({ config, client = createCompetitionClient({ logger }), models = require('../../models'), now = () => new Date() } = {}) => {
  const { sequelize, CompetitionFeePayment, Invoice, InvoiceLine, Payment, Branch } = models;
  const { nextInvoiceNumber } = require('../../utils/documentNumber');
  const { getVnpayConfig, assertVnpayEnabled } = require('../../utils/paymentConfig');
  const { buildPaymentUrl, buildTxnRef } = require('../../utils/vnpay');
  const AuditService = require('../../services/AuditService');

  const view = (fee) => ({
    id: fee.id,
    kind: fee.kind,
    targetId: fee.targetId,
    targetName: fee.targetName,
    seats: fee.seats,
    amount: fee.amount,
    status: fee.status,
    expiresAt: new Date(fee.expiresAt).toISOString()
  });

  // ---------- gọi competition-service bằng danh tính của app chính ----------
  const callService = async (method, path, idempotencyKey) => {
    const principal = { sub: 'bd:core', scope: ['hold:manage'], org: ['*'], player: null, playerName: null };
    const headers = {
      Authorization: `Bearer ${signServiceToken(config, principal)}`,
      Accept: 'application/json',
      'X-Request-Id': randomUUID()
    };
    if (method !== 'GET') headers['Idempotency-Key'] = idempotencyKey || randomUUID();
    const res = await client.request({ url: `${config.serviceUrl}/v1${path}`, method, headers });
    let body = null;
    try { body = await res.json(); } catch { /* không phải JSON */ }
    return { status: res.status, body };
  };

  const releaseHoldQuietly = async (holdId) => {
    try {
      await callService('POST', `/holds/${holdId}/release`, `fee-release-${holdId}`);
    } catch (err) {
      logger.warn({ holdId, ...errorFields(err) }, 'Không nhả được giữ chỗ — sẽ tự hết hạn');
    }
  };

  const buildUrl = (fee, invoiceNo, ipAddr, at) => {
    const vnp = getVnpayConfig();
    return buildPaymentUrl({
      config: vnp,
      txnRef: buildTxnRef(invoiceNo, at),
      amount: fee.amount,
      orderInfo: `Le phi thi dau ${invoiceNo}`,
      ipAddr,
      now: at,
      expireAt: new Date(fee.expiresAt)
    });
  };

  const payableNow = (fee, at) => fee.status === 'pending' && new Date(fee.expiresAt) > at;

  // ---------- khách đăng ký giải / buổi có phí ----------
  /**
   * Gọi từ cổng NGAY SAU KHI service trả 201 kèm `myHold` của chính người gọi. Idempotent theo `hold.id`: gọi lại (bấm đăng ký hai lần,
   * phản hồi phát lại) trả đúng bản ghi cũ. Lỗi sau khi giữ chỗ đã tạo → nhả giữ chỗ rồi ném lỗi (khách không bị giữ chỗ mà không có cách trả).
   */
  const onHoldCreated = async ({ customerId, kind, targetId, detail, ipAddr = null }) => {
    const hold = detail && detail.myHold;
    if (!hold || !hold.isOwner) return null;
    const at = now();
    const existing = await CompetitionFeePayment.findOne({ where: { holdId: hold.id }, include: [{ model: Invoice, as: 'invoice', attributes: ['invoiceNo'] }] });
    if (existing) {
      if (existing.customerId !== customerId) throw httpError('Không tìm thấy giữ chỗ', 404);
      return { ...view(existing), paymentUrl: payableNow(existing, at) ? buildUrl(existing, existing.invoice.invoiceNo, ipAddr, at) : null };
    }
    try {
      assertVnpayEnabled();
      const wantedBranch = branchIdFromOrganizer(detail.organizerRef);
      const branch = (wantedBranch && (await Branch.findByPk(wantedBranch))) || (await Branch.findOne({ order: [['id', 'ASC']] }));
      if (!branch) throw httpError('Chưa có chi nhánh để lập hoá đơn', 500);
      const created = await sequelize.transaction(async (transaction) => {
        const invoice = await Invoice.create({
          branchId: branch.id,
          invoiceNo: await nextInvoiceNumber(branch.id, transaction),
          status: 'issued',
          isCompetitionFee: true,
          courtFee: 0,
          extrasFee: 0,
          discountAmount: 0,
          totalAmount: hold.amount
        }, { transaction });
        await InvoiceLine.create({
          invoiceId: invoice.id,
          lineKind: 'other',
          description: `Lệ phí ${kind === 'tournament' ? 'giải' : 'buổi giao lưu'}: ${String(detail.name || '').slice(0, 120)}${hold.seats > 1 ? ` (${hold.seats} người)` : ''}`,
          quantity: hold.seats,
          unitPrice: Math.round(hold.amount / hold.seats),
          amount: hold.amount
        }, { transaction });
        await Payment.create({
          branchId: branch.id,
          invoiceId: invoice.id,
          method: 'transfer',
          provider: 'vnpay',
          status: 'pending',
          amount: hold.amount,
          employeeId: null,
          idempotencyKey: `competition-fee-${hold.id}`
        }, { transaction });
        const fee = await CompetitionFeePayment.create({
          customerId,
          branchId: branch.id,
          kind,
          targetId,
          targetName: String(detail.name || '').slice(0, 160),
          holdId: hold.id,
          seats: hold.seats,
          amount: hold.amount,
          status: 'pending',
          invoiceId: invoice.id,
          expiresAt: new Date(hold.expiresAt)
        }, { transaction });
        await AuditService.record({
          branchId: branch.id, action: 'competition_fee.created', targetType: 'competition_fee', targetId: fee.id,
          newValues: { kind, targetId, holdId: hold.id, amount: hold.amount, invoiceNo: invoice.invoiceNo }, transaction
        });
        return { fee, invoiceNo: invoice.invoiceNo };
      });
      return { ...view(created.fee), paymentUrl: buildUrl(created.fee, created.invoiceNo, ipAddr, at) };
    } catch (err) {
      await releaseHoldQuietly(hold.id);
      throw err;
    }
  };

  const findOwn = async (id, customerId) => {
    const fee = await CompetitionFeePayment.findOne({ where: { id, customerId }, include: [{ model: Invoice, as: 'invoice', attributes: ['invoiceNo'] }] });
    if (!fee) throw httpError('Không tìm thấy khoản lệ phí', 404);
    return fee;
  };

  const getOwn = async (id, customerId) => view(await findOwn(id, customerId));

  /** Các khoản của CHÍNH khách (mới nhất trước); lọc theo loại + mã giải/buổi để trang giải tìm khoản đang chờ trả của mình. */
  const listOwn = async ({ customerId, kind = null, targetId = null, limit = 20 }) => {
    const where = { customerId };
    if (kind) where.kind = kind;
    if (targetId) where.targetId = String(targetId);
    const rows = await CompetitionFeePayment.findAll({ where, order: [['id', 'DESC']], limit });
    return rows.map(view);
  };

  /** Khách bấm "Thanh toán lại" (đóng cổng giữa chừng): URL mới với mã tham chiếu mới, hạn = hạn giữ chỗ. */
  const payUrl = async (id, customerId, ipAddr = null) => {
    assertVnpayEnabled();
    const fee = await findOwn(id, customerId);
    const at = now();
    if (!payableNow(fee, at)) throw httpError('Khoản lệ phí này không còn thanh toán được (đã trả, đã huỷ hoặc quá hạn giữ chỗ)', 409);
    return { paymentUrl: buildUrl(fee, fee.invoice.invoiceNo, ipAddr, at) };
  };

  // ---------- sau khi tiền về ----------
  const markFailed = async (fee, code, message) => {
    await fee.update({ status: 'paid_unconfirmed', lastError: String(code).slice(0, 255) });
    await AuditService.recordSafe({
      branchId: fee.branchId, action: 'competition_fee.paid_unconfirmed', targetType: 'competition_fee', targetId: fee.id, outcome: 'failure',
      newValues: { holdId: fee.holdId, amount: fee.amount, code, message, invoiceId: fee.invoiceId }
    });
    logger.error({ feeId: fee.id, code }, 'Đã nhận lệ phí thi đấu nhưng không xác nhận được chỗ — cần hoàn tiền thủ công');
  };

  /** Xác nhận giữ chỗ cho khoản đã `paid`. Idempotent; lỗi tạm thời giữ nguyên `paid` để lần quét sau thử lại. */
  const confirmFee = async (feeId) => {
    const fee = await CompetitionFeePayment.findByPk(feeId);
    if (!fee || fee.status !== 'paid') return fee;
    await fee.update({ confirmAttempts: fee.confirmAttempts + 1 });
    let result;
    try {
      result = await callService('POST', `/holds/${fee.holdId}/confirm`, `fee-confirm-${fee.id}`);
    } catch (err) {
      await fee.update({ lastError: String(err.code || err.message).slice(0, 255) });
      if (fee.confirmAttempts >= MAX_CONFIRM_ATTEMPTS) await markFailed(fee, 'SERVICE_UNAVAILABLE', 'Dịch vụ thi đấu không phản hồi');
      return fee;
    }
    if (result.status === 200) {
      await fee.update({ status: 'confirmed', confirmedAt: now(), lastError: null });
      await AuditService.recordSafe({
        branchId: fee.branchId, action: 'competition_fee.confirmed', targetType: 'competition_fee', targetId: fee.id,
        newValues: { holdId: fee.holdId, outcome: result.body?.data?.outcome || null }
      });
      return fee;
    }
    const code = result.body?.code || `HTTP_${result.status}`;
    if (result.status === 409 || result.status === 404 || result.status === 422) {
      if (FINAL_FAILURES.has(code) || result.status === 404 || result.status === 422) await markFailed(fee, code, result.body?.message);
      else await fee.update({ lastError: code });
      return fee;
    }
    // 5xx / 502 do cổng / 403 cấu hình sai: tạm thời, thử lại.
    await fee.update({ lastError: code });
    if (fee.confirmAttempts >= MAX_CONFIRM_ATTEMPTS) await markFailed(fee, code, 'Quá số lần thử xác nhận');
    return fee;
  };

  const confirmByInvoice = async (invoiceId) => {
    const fee = await CompetitionFeePayment.findOne({ where: { invoiceId, status: 'paid' }, attributes: ['id'] });
    return fee ? confirmFee(fee.id) : null;
  };

  // ---------- khách bỏ / quá hạn ----------
  const closeUnpaid = async (feeId, status, reason) =>
    sequelize.transaction(async (transaction) => {
      const fee = await CompetitionFeePayment.findByPk(feeId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!fee || fee.status !== 'pending') return false;
      await fee.update({ status }, { transaction });
      // Chỉ đóng giao dịch còn `pending`: đã `paid` (IPN vừa tới) thì để nguyên — nhánh `paid` sẽ xử lý.
      const [closed] = await Payment.update({ status: 'cancelled' }, { where: { invoiceId: fee.invoiceId, status: 'pending' }, transaction });
      if (closed) await Invoice.update({ status: 'void' }, { where: { id: fee.invoiceId }, transaction });
      await AuditService.record({ branchId: fee.branchId, action: `competition_fee.${status}`, targetType: 'competition_fee', targetId: fee.id, newValues: { reason, holdId: fee.holdId }, transaction });
      return true;
    });

  /** Khách tự rút khi mới giữ chỗ (gọi sau khi service nhả giữ chỗ thành công). */
  const cancelPending = async ({ customerId, kind, targetId }) => {
    const rows = await CompetitionFeePayment.findAll({ where: { customerId, kind, targetId, status: 'pending' }, attributes: ['id'] });
    for (const row of rows) await closeUnpaid(row.id, 'cancelled', 'customer_cancelled');
    return rows.length;
  };

  /** Tác vụ nền 5 phút: đóng khoản quá hạn (+ ân hạn cho IPN trễ) và thử lại xác nhận cho khoản đã trả mà service chưa nhận. */
  const sweep = async () => {
    const at = now();
    const stale = await CompetitionFeePayment.findAll({
      where: { status: 'pending', expiresAt: { [Op.lt]: new Date(at.getTime() - GRACE_MS) } },
      attributes: ['id'],
      limit: 200
    });
    let expired = 0;
    for (const row of stale) if (await closeUnpaid(row.id, 'expired', 'hold_expired')) expired += 1;
    const unpaidConfirm = await CompetitionFeePayment.findAll({ where: { status: 'paid' }, attributes: ['id'], limit: 100 });
    for (const row of unpaidConfirm) await confirmFee(row.id);
    return { expired, retried: unpaidConfirm.length };
  };

  // ---------- đối soát cho quầy ----------
  const listForStaff = async ({ status = 'paid_unconfirmed', branchId = null, limit = 100 } = {}) => {
    const where = { status };
    if (branchId) where.branchId = branchId;
    const rows = await CompetitionFeePayment.findAll({
      where,
      include: [{ model: Invoice, as: 'invoice', attributes: ['invoiceNo'] }, { model: models.Customer, as: 'customer', attributes: ['id', 'fullName', 'phone'] }],
      order: [['updatedAt', 'DESC']],
      limit
    });
    return rows.map((fee) => ({
      ...view(fee),
      invoiceNo: fee.invoice?.invoiceNo || null,
      customerId: fee.customerId,
      customerName: fee.customer?.fullName || null,
      customerPhone: fee.customer?.phone || null,
      lastError: fee.lastError,
      paidAt: fee.paidAt ? new Date(fee.paidAt).toISOString() : null
    }));
  };

  /** Nhân viên đánh dấu đã hoàn tiền tại quầy cho khoản `paid_unconfirmed` (đóng vụ đối soát); không đụng tiền qua cổng. */
  const resolveRefunded = async ({ id, actor, note, requestId, branchId = null }) => {
    const fee = await CompetitionFeePayment.findByPk(id);
    if (!fee || (branchId && fee.branchId !== branchId)) throw httpError('Không tìm thấy khoản lệ phí', 404);
    if (fee.status !== 'paid_unconfirmed') throw httpError('Chỉ đóng được khoản đang chờ đối soát (paid_unconfirmed)', 409);
    await fee.update({ status: 'cancelled', lastError: null });
    await Payment.update({ status: 'refunded' }, { where: { invoiceId: fee.invoiceId, status: 'paid' } });
    await Invoice.update({ status: 'void' }, { where: { id: fee.invoiceId } });
    await AuditService.record({
      actor, branchId: fee.branchId, action: 'competition_fee.refunded_manually', targetType: 'competition_fee', targetId: fee.id,
      newValues: { note: note || null, amount: fee.amount }, requestId
    });
    return view(fee);
  };

  return { onHoldCreated, getOwn, listOwn, payUrl, confirmFee, confirmByInvoice, cancelPending, sweep, listForStaff, resolveRefunded, view, GRACE_MS };
};

module.exports = { createFeeService, GRACE_MS, MAX_CONFIRM_ATTEMPTS, FINAL_FAILURES, branchIdFromOrganizer };

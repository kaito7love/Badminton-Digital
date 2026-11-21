const { getFeeService } = require('../integrations/competition/feeInstance');
const { successResponse } = require('../utils/responseHandler');

const service = () => {
  const svc = getFeeService();
  if (!svc) {
    const error = new Error('Tính năng thi đấu chưa được bật.');
    error.statusCode = 503;
    throw error;
  }
  return svc;
};

const getMine = async (req, res, next) => {
  try {
    return successResponse(res, await service().getOwn(Number(req.params.id), req.user.customer?.id), 'Khoản lệ phí');
  } catch (err) { return next(err); }
};

const listMine = async (req, res, next) => {
  try {
    const { kind, targetId } = req.query;
    return successResponse(res, await service().listOwn({ customerId: req.user.customer?.id, kind, targetId }), 'Các khoản lệ phí của tôi');
  } catch (err) { return next(err); }
};

const createPayUrl = async (req, res, next) => {
  try {
    return successResponse(res, await service().payUrl(Number(req.params.id), req.user.customer?.id, req.ip), 'Đã tạo liên kết thanh toán VNPay');
  } catch (err) { return next(err); }
};

const listForStaff = async (req, res, next) => {
  try {
    const items = await service().listForStaff({ status: req.query.status || 'paid_unconfirmed', branchId: req.branchId || null });
    return successResponse(res, items, 'Danh sách đối soát lệ phí thi đấu');
  } catch (err) { return next(err); }
};

const resolveRefunded = async (req, res, next) => {
  try {
    const svc = service();
    const result = await svc.resolveRefunded({ id: Number(req.params.id), actor: req.user, note: req.body.note, requestId: req.requestId, branchId: req.branchId || null });
    return successResponse(res, result, 'Đã đóng khoản đối soát (hoàn tiền thủ công)');
  } catch (err) { return next(err); }
};

module.exports = { getMine, listMine, createPayUrl, listForStaff, resolveRefunded };

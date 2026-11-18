const SystemAuditService = require('../services/SystemAuditService');
const { successResponse } = require('../utils/responseHandler');

const list = async (req, res, next) => {
  try {
    const result = await SystemAuditService.list(req.query);
    return successResponse(res, result.rows, 'Audit logs retrieved', 200, result.meta);
  } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
  try {
    return successResponse(res, await SystemAuditService.getById(Number(req.params.id)), 'Audit log retrieved');
  } catch (err) { next(err); }
};

const facets = async (req, res, next) => {
  try { return successResponse(res, await SystemAuditService.facets(), 'Audit facets retrieved'); } catch (err) { next(err); }
};

const summary = async (req, res, next) => {
  try { return successResponse(res, await SystemAuditService.summary(), 'Audit summary retrieved'); } catch (err) { next(err); }
};

const exportCsv = async (req, res, next) => {
  try {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nhat-ky-he-thong-${new Date().toISOString().slice(0, 10)}.csv"`);
    await SystemAuditService.exportCsv(req.query, req.user, (chunk) => res.write(chunk), { requestId: req.requestId });
    res.end();
  } catch (err) {
    // Đã gửi một phần thì không thể đổi mã trạng thái nữa — kết thúc luồng; chưa gửi gì thì để errorHandler trả lỗi.
    if (res.headersSent) return res.end();
    next(err);
  }
};

module.exports = { list, getById, facets, summary, exportCsv };

const StaffInboxService = require('../services/StaffInboxService');
const { successResponse } = require('../utils/responseHandler');

const options = (req) => ({
  branchId: req.branchId ?? null,
  limit: req.query.limit ? Number(req.query.limit) : undefined,
  group: req.query.group || null,
  unreadOnly: req.query.unread === 'true'
});

const list = async (req, res, next) => {
  try {
    return successResponse(res, await StaffInboxService.list(req.user, options(req)), 'Inbox retrieved');
  } catch (err) { next(err); }
};

const markRead = async (req, res, next) => {
  try {
    return successResponse(res, await StaffInboxService.markAllRead(req.user, { branchId: req.branchId ?? null }), 'Inbox marked as read');
  } catch (err) { next(err); }
};

module.exports = { list, markRead };

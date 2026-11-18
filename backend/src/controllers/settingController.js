const SettingService = require('../services/SettingService');
const AuditService = require('../services/AuditService');
const { successResponse } = require('../utils/responseHandler');

// Mọi lần đổi cài đặt đều vào nhật ký kiểm toán với giá trị cũ → mới (kế hoạch 44). Cài đặt dùng chung toàn chuỗi
// nên branchId để trống; giá trị cũ/mới qua `redact` của AuditService.
const updateAudited = async (req, key, value) => {
  const previous = await SettingService.getSettingByKey(key);
  const updated = await SettingService.updateSetting(key, value);
  await AuditService.recordSafe({
    actor: req.user,
    action: 'setting.updated',
    targetType: 'setting',
    targetId: null,
    oldValues: { key, value: previous },
    newValues: { key, value: updated },
    requestId: req.requestId
  });
  return updated;
};

const getSettings = async (req, res, next) => {
  try {
    const settings = await SettingService.getAllSettings();
    return successResponse(res, settings, 'Settings retrieved successfully');
  } catch (err) {
    next(err);
  }
};

const updateSetting = async (req, res, next) => {
  try {
    const { key } = req.body;
    // discount_policy chỉ lưu đúng một trường đã kiểm 0–100 ở settingValidation.
    const value = key === 'discount_policy'
      ? { employeeMaxPercent: Number(req.body.value.employeeMaxPercent) }
      : req.body.value;
    const updated = await updateAudited(req, key, value);
    return successResponse(res, { [key]: updated }, 'Setting updated successfully');
  } catch (err) {
    next(err);
  }
};

const updatePricing = async (req, res, next) => {
  try {
    const updated = await updateAudited(req, 'pricing', req.body);
    return successResponse(res, { pricing: updated }, 'Pricing setting updated successfully');
  } catch (err) {
    next(err);
  }
};

const updateOperatingHours = async (req, res, next) => {
  try {
    const updated = await updateAudited(req, 'operating_hours', req.body);
    return successResponse(res, { operating_hours: updated }, 'Operating hours setting updated successfully');
  } catch (err) {
    next(err);
  }
};

const updateBranding = async (req, res, next) => {
  try {
    const updated = await updateAudited(req, 'branding', req.body);
    return successResponse(res, { branding: updated }, 'Branding setting updated successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getSettings,
  updateSetting,
  updatePricing,
  updateOperatingHours,
  updateBranding
};

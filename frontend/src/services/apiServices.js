import apiClient from './apiClient';

// ─── Auth ────────────────────────────────────────────────────────
export const authService = {
  login: (data) => apiClient.post('/auth/login', data),
  register: (data) => apiClient.post('/auth/register', data),
  logout: () => apiClient.post('/auth/logout'),
  refreshToken: () => apiClient.post('/auth/refresh-token'),
  changePassword: (data) => apiClient.put('/auth/change-password', data),
  listSessions: () => apiClient.get('/auth/sessions'),
  revokeSession: (id) => apiClient.delete(`/auth/sessions/${id}`),
  revokeOtherSessions: () => apiClient.post('/auth/sessions/revoke-others'),
  forgotPassword: (data) => apiClient.post('/auth/forgot-password', data),
  resetPassword: (data) => apiClient.post('/auth/reset-password', data),
};

// ─── Public (trang chủ, không cần đăng nhập) ─────────────────────
export const publicService = {
  getCourts: (params) => apiClient.get('/public/courts', { params }),
  checkAvailability: (params) => apiClient.get('/public/availability', { params }),
  // Lưới sân × giờ cả ngày cho trang Đặt sân: { date: 'YYYY-MM-DD', branchId? }.
  getDayAvailability: (params) => apiClient.get('/public/availability/day', { params }),
  getProducts: (params) => apiClient.get('/public/products', { params }),
  getProductById: (id, params) => apiClient.get(`/public/products/${id}`, { params }),
  getBranches: () => apiClient.get('/public/branches'),
  // Sơ đồ mặt bằng sân: file JSON tĩnh phục vụ trực tiếp từ backend (không
  // qua /api/v1), nên không dùng apiClient — origin tính từ VITE_API_BASE_URL
  // để chạy đúng cả khi frontend/backend khác domain ở production.
  getBranchLayout: async (branchId) => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
    const origin = apiBase.replace(/\/api\/v1\/?$/, '');
    const res = await fetch(`${origin}/static/layouts/branch-${branchId}.json`);
    if (!res.ok) return null;
    return res.json();
  },
};

// ─── Đơn hàng của khách (đặt online, nhận tại quầy) ─────────────
export const myOrderService = {
  getAll: (params) => apiClient.get('/my-orders', { params }),
  getById: (id) => apiClient.get(`/my-orders/${id}`),
  place: (data) => apiClient.post('/my-orders', data),
  cancel: (id) => apiClient.post(`/my-orders/${id}/cancel`),
  // Địa chỉ cổng VNPay để trả đơn (kế hoạch 57): { paymentUrl }
  getVnpayUrl: (id) => apiClient.post(`/my-orders/${id}/vnpay-url`),
};

// ─── VNPay: kết quả quay về (public, server tự xác minh chữ ký) ──
export const vnpayService = {
  getReturn: (query) => apiClient.get('/payments/vnpay/return', { params: query }),
};

// ─── Branches (chỉ admin — bộ chuyển chi nhánh) ─────────────────
export const branchService = {
  getAllBranches: () => apiClient.get('/branches'),
};

// ─── Courts ──────────────────────────────────────────────────────
export const courtService = {
  getAllCourts: () => apiClient.get('/courts'),
  getCourtById: (id) => apiClient.get(`/courts/${id}`),
  createCourt: (data) => apiClient.post('/courts', data),
  updateCourt: (id, data) => apiClient.put(`/courts/${id}`, data),
  deleteCourt: (id) => apiClient.delete(`/courts/${id}`),
  openCourt: (id, data) => apiClient.post(`/courts/${id}/open`, data),
  closeCourt: (id) => apiClient.post(`/courts/${id}/close`),
  transferCourt: (id, data) => apiClient.post(`/courts/${id}/transfer`, data),
  updateStatus: (id, status) => apiClient.put(`/courts/${id}/status`, { status }),
  updateLayout: (data) => apiClient.put('/courts/layout', data),
};

// ─── Bookings ────────────────────────────────────────────────────
export const bookingService = {
  getAllBookings: (params) => apiClient.get('/bookings', { params }),
  getBookingById: (id) => apiClient.get(`/bookings/${id}`),
  createBooking: (data) => apiClient.post('/bookings', data),
  updateBooking: (id, data) => apiClient.put(`/bookings/${id}`, data),
  cancelBooking: (id) => apiClient.delete(`/bookings/${id}`),
  confirmBooking: (id) => apiClient.put(`/bookings/${id}/confirm`),
  checkAvailability: (params) => apiClient.get('/bookings/availability', { params }),
};

// ─── Accessories (Vật tư / Kho) ─────────────────────────────────
export const accessoryService = {
  getAllAccessories: (params) => apiClient.get('/accessories', { params }),
  getAccessoryById: (id) => apiClient.get(`/accessories/${id}`),
  createAccessory: (data) => apiClient.post('/accessories', data),
  updateAccessory: (id, data) => apiClient.put(`/accessories/${id}`, data),
  deleteAccessory: (id) => apiClient.delete(`/accessories/${id}`),
};

// ─── Session Extras (Vật tư trong phiên chơi) ───────────────────
export const sessionService = {
  // Phiên đang chơi kèm `checkoutPreview` — số tiền do server tính, dùng cho modal thanh toán.
  getById: (sessionId) => apiClient.get(`/sessions/${sessionId}`),
  addExtra: (sessionId, data) => apiClient.post(`/sessions/${sessionId}/extras`, data),
  getExtras: (sessionId) => apiClient.get(`/sessions/${sessionId}/extras`),
  returnExtra: (sessionId, data) => apiClient.post(`/sessions/${sessionId}/extras/return`, data),
};

// ─── Suppliers (Nhà cung cấp) ────────────────────────────────────
export const supplierService = {
  getAllSuppliers: (params) => apiClient.get('/suppliers', { params }),
  getSupplierById: (id) => apiClient.get(`/suppliers/${id}`),
  createSupplier: (data) => apiClient.post('/suppliers', data),
  updateSupplier: (id, data) => apiClient.put(`/suppliers/${id}`, data),
  deleteSupplier: (id) => apiClient.delete(`/suppliers/${id}`),
};

// ─── Goods Receipts (Phiếu nhập kho) ─────────────────────────────
export const goodsReceiptService = {
  getAllGoodsReceipts: (params) => apiClient.get('/goods-receipts', { params }),
  getGoodsReceiptById: (id) => apiClient.get(`/goods-receipts/${id}`),
  createGoodsReceipt: (data) => apiClient.post('/goods-receipts', data),
};

// ─── Inventory (Tồn kho / Lịch sử kho / Điều chỉnh kho) ─────────
export const inventoryService = {
  getStockLevels: (params) => apiClient.get('/inventory/stock-levels', { params }),
  getProductStockLevels: (params) => apiClient.get('/inventory/product-stock-levels', { params }),
  getMovements: (params) => apiClient.get('/inventory/movements', { params }),
  createAdjustment: (data) => apiClient.post('/inventory/adjustments', data),
};

// ─── Product Categories (Danh mục bán lẻ — dùng chung toàn chuỗi) ─
export const productCategoryService = {
  getAll: (params) => apiClient.get('/product-categories', { params }),
  create: (data) => apiClient.post('/product-categories', data),
  update: (id, data) => apiClient.put(`/product-categories/${id}`, data),
  delete: (id) => apiClient.delete(`/product-categories/${id}`),
};

// ─── Products & Variants (Catalog bán lẻ) ────────────────────────
export const productService = {
  getAll: (params) => apiClient.get('/products', { params }),
  getById: (id) => apiClient.get(`/products/${id}`),
  create: (data) => apiClient.post('/products', data),
  update: (id, data) => apiClient.put(`/products/${id}`, data),
  addVariant: (id, data) => apiClient.post(`/products/${id}/variants`, data),
  updateVariant: (variantId, data) => apiClient.put(`/products/variants/${variantId}`, data),
};

// ─── Sales Orders (Bán lẻ tại quầy — POS, độc lập luồng sân) ─────
export const salesOrderService = {
  getAll: (params) => apiClient.get('/sales-orders', { params }),
  create: (data) => apiClient.post('/sales-orders', data),
  getById: (id) => apiClient.get(`/sales-orders/${id}`),
  addLine: (id, data) => apiClient.post(`/sales-orders/${id}/lines`, data),
  removeLine: (id, lineId) => apiClient.delete(`/sales-orders/${id}/lines/${lineId}`),
  applyVoucher: (id, voucherCode) => apiClient.post(`/sales-orders/${id}/voucher`, { voucherCode }),
  // Huỷ đơn chưa thanh toán — backend hoàn kho cả đơn trong một lần. Đơn khách đặt online bắt buộc `reason`
  // (kế hoạch 71 · E3); đơn tại quầy thì bỏ trống.
  cancel: (id, reason) => apiClient.post(`/sales-orders/${id}/cancel`, reason ? { reason } : {}),
  checkout: (id, data) => {
    const { idempotencyKey, ...payload } = data;
    const requestKey = idempotencyKey || crypto.randomUUID();
    return apiClient.post(`/sales-orders/${id}/checkout`, payload, {
      headers: { 'Idempotency-Key': requestKey }
    });
  },
};

// ─── Vouchers (Mã giảm giá — dùng chung online + POS) ────────────
export const voucherService = {
  getAll: (params) => apiClient.get('/vouchers', { params }),
  getById: (id) => apiClient.get(`/vouchers/${id}`),
  create: (data) => apiClient.post('/vouchers', data),
  update: (id, data) => apiClient.put(`/vouchers/${id}`, data),
  deactivate: (id) => apiClient.post(`/vouchers/${id}/deactivate`),
  preview: (code, orderAmount) => apiClient.post('/vouchers/preview', { code, orderAmount }),
};

// ─── Customers ───────────────────────────────────────────────────
// Thông báo trong ứng dụng của khách (kế hoạch 43).
export const notificationService = {
  list: (params) => apiClient.get('/notifications', { params }),
  markRead: (id) => apiClient.put(`/notifications/${id}/read`),
  markAllRead: () => apiClient.put('/notifications/read-all')
};

export const customerService = {
  getAllCustomers: (params) => apiClient.get('/customers', { params }),
  getCustomerById: (id) => apiClient.get(`/customers/${id}`),
  createCustomer: (data) => apiClient.post('/customers', data),
  updateCustomer: (id, data) => apiClient.put(`/customers/${id}`, data),
  getHistory: (id) => apiClient.get(`/customers/${id}/history`),
  mergeIntoAccount: (id, accountCustomerId) =>
    apiClient.post(`/customers/${id}/merge-into-account`, { accountCustomerId }),
};

// ─── Employees ───────────────────────────────────────────────────
export const employeeService = {
  getAllEmployees: (params) => apiClient.get('/employees', { params }),
  getEmployeeById: (id) => apiClient.get(`/employees/${id}`),
  createEmployee: (data) => apiClient.post('/employees', data),
  updateEmployee: (id, data) => apiClient.put(`/employees/${id}`, data),
  getActivityLogs: (id) => apiClient.get(`/employees/${id}/activity-logs`),
  // "Cho nghỉ việc": backend xoá mềm (paranoid — chỉ ghi deleted_at), lịch sử và nhật ký vẫn giữ.
  deleteEmployee: (id) => apiClient.delete(`/employees/${id}`),
  // Nhân viên đã nghỉ + cho đi làm lại (kế hoạch 80).
  getRetiredEmployees: (params) => apiClient.get('/employees/retired', { params }),
  restoreEmployee: (id) => apiClient.post(`/employees/${id}/restore`),
};

// ─── Payments ────────────────────────────────────────────────────
export const paymentService = {
  checkout: (data) => {
    const { idempotencyKey, ...payload } = data;
    const requestKey = idempotencyKey || crypto.randomUUID();
    return apiClient.post('/payments/checkout', payload, {
      headers: { 'Idempotency-Key': requestKey }
    });
  },
  applyDiscount: (id, data) => apiClient.post(`/payments/${id}/apply-discount`, data),
};

// ─── Invoices ────────────────────────────────────────────────────
export const invoiceService = {
  getInvoiceById: (id) => apiClient.get(`/invoices/${id}`),
  exportPdf: (id) => apiClient.get(`/invoices/${id}/export-pdf`, { responseType: 'blob' }),
  voidInvoice: (id, { reason }) => apiClient.post(`/invoices/${id}/void`, { reason }),
};

// ─── Activity Log (Nhật ký hoạt động, admin/branch_manager) ──────
export const activityLogService = {
  list: (params) => apiClient.get('/activity-logs', { params }),
};

// ─── Inbox (thông báo của nhân sự — kế hoạch 44, phần B) ─────────
export const inboxService = {
  list: (params) => apiClient.get('/inbox', { params }),
  markRead: () => apiClient.put('/inbox/read'),
};

// ─── Audit (Nhật ký hệ thống, chỉ admin — kế hoạch 44) ─────────────
export const auditService = {
  list: (params) => apiClient.get('/audit/logs', { params }),
  get: (id) => apiClient.get(`/audit/logs/${id}`),
  facets: () => apiClient.get('/audit/facets'),
  summary: () => apiClient.get('/audit/summary'),
  exportCsv: (params) => apiClient.get('/audit/export', { params, responseType: 'blob' }),
};

// ─── Reports ─────────────────────────────────────────────────────
export const reportService = {
  getDashboard: () => apiClient.get('/reports/dashboard'),
  getRevenueReport: (params) => apiClient.get('/reports/revenue', { params }),
  getTopCourts: (params) => apiClient.get('/reports/top-courts', { params }),
  getTopAccessories: (params) => apiClient.get('/reports/top-accessories', { params }),
  getRevenueBreakdown: (params) => apiClient.get('/reports/revenue-breakdown', { params }),
  getInventoryReconciliation: (params) => apiClient.get('/reports/inventory-reconciliation', { params }),
  getOccupancyReport: (params) => apiClient.get('/reports/occupancy', { params }),
  exportExcel: (params) => apiClient.get('/reports/export-excel', { params, responseType: 'blob' }),
  exportPdf: (params) => apiClient.get('/reports/export-pdf', { params, responseType: 'blob' }),
};

// ─── History ─────────────────────────────────────────────────────
export const historyService = {
  getSessions: (params) => apiClient.get('/sessions/history', { params }),
  getBookings: (params) => apiClient.get('/bookings', { params }),
};

// ─── Settings ────────────────────────────────────────────────────
export const settingService = {
  getAll: () => apiClient.get('/settings'),
  update: (key, value) => apiClient.put('/settings', { key, value }),
  updatePricing: (data) => apiClient.put('/settings/pricing', data),
  updateAccessoryPricing: (data) => apiClient.put('/settings/accessory-pricing', data),
  updateOperatingHours: (data) => apiClient.put('/settings/operating-hours', data),
  updateBranding: (data) => apiClient.put('/settings/branding', data),
};

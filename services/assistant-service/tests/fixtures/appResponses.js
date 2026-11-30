// Response THẬT của app chính (lấy từ server thử chạy `main` + DB seed ngày 01/12/2026), rút bớt số dòng.
// Đổi hình dạng API mà quên sửa phần rút gọn thì test đỏ.
module.exports = {
  dashboard: { todayRevenue: 0, totalCourts: 4, operatingCourts: 4, activeCourts: 2, occupancyRate: 50, lowStockCount: 0 },
  revenue: [
    { date: '2026-11-29', totalRevenue: '3800000.00', totalTransactions: 1 },
    { date: '2026-11-28', totalRevenue: '175000.00', totalTransactions: 1 },
    { date: '2026-11-27', totalRevenue: '475000.00', totalTransactions: 1 }
  ],
  revenueBreakdown: {
    dataFrom: '2026-08-16',
    breakdown: [
      { bucket: '2026-11-29', source: 'retail', amount: '3800000.00', quantity: '1' },
      { bucket: '2026-11-28', source: 'retail', amount: '175000.00', quantity: '5' },
      { bucket: '2026-11-27', source: 'discount', amount: '-25000.00', quantity: '1' },
      { bucket: '2026-11-27', source: 'retail', amount: '500000.00', quantity: '2' }
    ],
    discounts: [{ invoiceNo: 'BD-1-00000006', branchId: 1, employeeName: 'Quản Trị Viên', amount: -25000, createdAt: '2026-11-27T14:30:00.000Z' }]
  },
  topCourts: [
    { courtId: 1, totalSessions: 1, totalDurationSeconds: null, court: { name: 'Sân số 1 (Thường)' } },
    { courtId: 3, totalSessions: 1, totalDurationSeconds: 5400, court: { name: 'Sân số 3 (Thường)' } }
  ],
  topAccessories: [{ extraId: 1, totalQuantitySold: '4', totalRevenue: '100000.00', extra: { name: 'Cầu lông Yonex King (Quả)', price: '25000.00' } }],
  stockLevels: [
    { id: 1, extraId: 1, branchId: 1, quantity: 141, averageCost: '18333.33', extra: { id: 1, name: 'Cầu lông Yonex King (Quả)', price: '25000.00', lowStockThreshold: 10 } },
    { id: 2, extraId: 2, branchId: 1, quantity: 3, averageCost: '22000.00', extra: { id: 2, name: 'Thuê Vợt Badminton Pro (Lượt)', price: '30000.00', lowStockThreshold: 3 } }
  ],
  productStockLevels: [
    { id: 1, productVariantId: 1, branchId: 1, quantity: 7, averageCost: '3600000.00', variant: { id: 1, sku: 'YNX-AX100ZZ', size: null, color: 'Đen Cam', listPrice: '4500000.00', lowStockThreshold: 2, product: { id: 1, name: 'Vợt Yonex Astrox 100ZZ' } } }
  ],
  bookings: [
    { id: 1, branchId: 1, courtId: 1, customerId: 3, bookingDate: '2026-12-01', startTime: '06:00:00', endTime: '08:00:00', status: 'confirmed', court: { id: 1, name: 'Sân số 1 (Thường)' }, customer: { id: 3, fullName: 'Anh Minh', phone: '0911000001' } },
    { id: 6, branchId: 1, courtId: 3, customerId: 8, bookingDate: '2026-12-01', startTime: '07:00:00', endTime: '08:00:00', status: 'pending', court: { id: 3, name: 'Sân số 3 (Thường)' }, customer: { id: 8, fullName: 'Chị Vy', phone: '0911000006' } }
  ],
  courts: [
    {
      id: 1, branchId: 1, name: 'Sân số 1 (Thường)', status: 'active', peakPricePerHour: '90000.00', offpeakPricePerHour: '60000.00', note: 'Gần cửa ra vào',
      sessions: [{ id: 1, courtId: 1, customerId: 9, startTime: '2026-11-29T18:57:16.000Z', endTime: null, status: 'playing', customer: { id: 9, fullName: 'Nhóm anh Phúc', phone: null } }],
      state: 'PLAYING'
    },
    { id: 2, branchId: 1, name: 'Sân số 2 (Thường)', status: 'active', peakPricePerHour: '90000.00', offpeakPricePerHour: '60000.00', sessions: [], state: 'AVAILABLE' }
  ],
  sessionHistory: [
    {
      id: 5, courtId: 2, startTime: '2026-11-30T11:00:00.000Z', endTime: '2026-11-30T12:30:00.000Z', durationSeconds: 5400,
      court: { id: 2, name: 'Sân số 2 (Thường)' }, customer: { id: 4, fullName: 'Anh Tuấn', phone: '0911000002' },
      invoice: { id: 9, invoiceNo: 'BD-1-00000009', status: 'paid', courtFee: '120000.00', extrasFee: '50000.00', discountAmount: '0.00', totalAmount: '170000.00' },
      sessionExtras: [{ id: 1, quantity: 2, unitPrice: '25000.00', subtotal: '50000.00', extra: { id: 1, name: 'Cầu lông Yonex King (Quả)' } }]
    }
  ]
};

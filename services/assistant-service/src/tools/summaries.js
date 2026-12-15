// Rút gọn kết quả API trước khi đưa cho model (kế hoạch 77 §3) — phần PURE, có test.
// Luật: KHÔNG bao giờ để lọt tên, số điện thoại, email của khách hay tên nhân viên (gói free của nhà cung cấp AI cho họ
// dùng và đọc nội dung — Q2). Chỉ giữ tên sân, giờ, trạng thái, số tiền, tên món.

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const hhmm = (t) => (typeof t === 'string' ? t.slice(0, 5) : null);

const localTime = (iso, timezone) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
};

const sumBy = (rows, f) => rows.reduce((s, r) => s + f(r), 0);

const dashboard = (d) => ({
  doanhThuHomNay: num(d.todayRevenue),
  tongSoSan: num(d.totalCourts),
  sanDangHoatDong: num(d.operatingCourts),
  sanDangCoNguoiChoi: num(d.activeCourts),
  tyLeSanDangChoiPhanTram: num(d.occupancyRate),
  soMatHangSapHet: num(d.lowStockCount)
});

// Khớp REVENUE_SOURCE_CASE trong backend/src/services/ReportService.js.
const SOURCE_LABELS = {
  court: 'tiền sân',
  session_extra: 'đồ gọi kèm khi chơi',
  retail: 'bán hàng (quầy và online)',
  competition_fee: 'lệ phí thi đấu',
  discount: 'giảm giá',
  other: 'khác'
};

const revenue = (rows, breakdown) => {
  const series = (rows || [])
    .map((r) => ({ ky: r.date || r.period || r.bucket, doanhThu: num(r.totalRevenue), soGiaoDich: num(r.totalTransactions) }))
    .sort((a, b) => String(a.ky).localeCompare(String(b.ky)));
  const bySource = {};
  for (const b of (breakdown && breakdown.breakdown) || []) {
    const key = SOURCE_LABELS[b.source] || b.source;
    bySource[key] = (bySource[key] || 0) + num(b.amount);
  }
  return {
    theoKy: series,
    tongDoanhThu: sumBy(series, (r) => r.doanhThu),
    tongGiaoDich: sumBy(series, (r) => r.soGiaoDich),
    theoNguon: bySource,
    // Danh sách giảm giá (có tên nhân viên) cố ý bỏ — chỉ giữ tổng ở theoNguon['giảm giá'].
    duLieuCoTuNgay: (breakdown && breakdown.dataFrom) || null
  };
};

const topCourts = (rows) =>
  (rows || []).map((r) => ({
    san: (r.court && r.court.name) || `Sân #${r.courtId}`,
    soPhien: num(r.totalSessions),
    soGioChoi: r.totalDurationSeconds == null ? null : Math.round((num(r.totalDurationSeconds) / 3600) * 10) / 10
  }));

const topItems = (rows) =>
  (rows || []).map((r) => ({
    mon: (r.extra && r.extra.name) || `Món #${r.extraId}`,
    soLuongBan: num(r.totalQuantitySold),
    doanhThu: num(r.totalRevenue)
  }));

const stock = (extras, products, { onlyLow }) => {
  const items = [
    ...(extras || []).map((s) => ({
      ten: (s.extra && s.extra.name) || `Món #${s.extraId}`,
      loai: 'đồ dịch vụ tại sân',
      tonKho: num(s.quantity),
      nguongBaoHet: s.extra ? num(s.extra.lowStockThreshold) : null
    })),
    ...(products || []).map((s) => {
      const v = s.variant || {};
      const name = [v.product && v.product.name, v.color, v.size].filter(Boolean).join(' · ');
      return { ten: name || v.sku || `Mã #${s.productVariantId}`, sku: v.sku || null, loai: 'hàng bán lẻ', tonKho: num(s.quantity), nguongBaoHet: num(v.lowStockThreshold) };
    })
  ].map((i) => ({ ...i, sapHet: i.nguongBaoHet != null && i.tonKho <= i.nguongBaoHet }));
  const list = onlyLow ? items.filter((i) => i.sapHet) : items;
  return { soMatHang: list.length, soMatHangSapHet: items.filter((i) => i.sapHet).length, matHang: list.slice(0, 60), biCat: list.length > 60 };
};

const STATUS_LABELS = { pending: 'chờ xác nhận', confirmed: 'đã xác nhận', cancelled: 'đã huỷ', completed: 'đã chơi xong' };

const bookings = (rows) => {
  const list = (rows || []).map((b) => ({
    san: (b.court && b.court.name) || `Sân #${b.courtId}`,
    ngay: b.bookingDate,
    tu: hhmm(b.startTime),
    den: hhmm(b.endTime),
    trangThai: STATUS_LABELS[b.status] || b.status
    // Cố ý KHÔNG có tên / số điện thoại khách.
  }));
  const demTheoTrangThai = {};
  for (const b of list) demTheoTrangThai[b.trangThai] = (demTheoTrangThai[b.trangThai] || 0) + 1;
  return { soLich: list.length, demTheoTrangThai, lich: list.slice(0, 80), biCat: list.length > 80 };
};

const COURT_STATUS = { active: 'đang hoạt động', inactive: 'ngưng hoạt động', maintenance: 'đang bảo trì' };
const COURT_STATE = { PLAYING: 'đang có người chơi', AVAILABLE: 'trống', MAINTENANCE: 'đang bảo trì', INACTIVE: 'ngưng hoạt động' };

const courts = (rows, timezone) =>
  (rows || []).map((c) => {
    const playing = (c.sessions || []).find((s) => s.status === 'playing');
    return {
      san: c.name,
      trangThaiSan: COURT_STATUS[c.status] || c.status,
      hienTai: COURT_STATE[c.state] || c.state || (playing ? 'đang có người chơi' : 'trống'),
      batDauChoiLuc: playing ? localTime(playing.startTime, timezone) : null,
      giaGioCaoDiem: num(c.peakPricePerHour),
      giaGioThuong: num(c.offpeakPricePerHour)
    };
  });

const sessionHistory = (rows, meta, timezone) => {
  const list = (rows || []).map((s) => {
    const inv = s.invoice || {};
    return {
      san: (s.court && s.court.name) || `Sân #${s.courtId}`,
      batDau: localTime(s.startTime, timezone),
      ketThuc: localTime(s.endTime, timezone),
      soPhut: s.durationSeconds == null ? null : Math.round(num(s.durationSeconds) / 60),
      tienSan: inv.courtFee == null ? null : num(inv.courtFee),
      tienDoGoiKem: inv.extrasFee == null ? null : num(inv.extrasFee),
      giamGia: inv.discountAmount == null ? null : num(inv.discountAmount),
      tongTien: inv.totalAmount == null ? null : num(inv.totalAmount),
      hoaDon: inv.status || null,
      doGoiKem: (s.sessionExtras || []).map((x) => `${(x.extra && x.extra.name) || 'món'} × ${num(x.quantity)}`)
    };
  });
  return { soPhien: list.length, tongSoPhienTrongNgay: meta && meta.total != null ? num(meta.total) : list.length, phien: list };
};

module.exports = { dashboard, revenue, topCourts, topItems, stock, bookings, courts, sessionHistory, localTime, num };

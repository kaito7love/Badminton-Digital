// Trình bày kết quả công cụ thành câu trả lời ĐỌC ĐƯỢC (phần PURE, có test).
// Dùng ở hai chỗ:
//   - adapter `fake` (chạy thử không có khoá AI) — thay cho việc in JSON thô;
//   - lõi (`loop.js`) khi model thật đã gọi công cụ nhưng trả về câu rỗng — người dùng vẫn nhận được dữ liệu.
// Chỉ dùng cú pháp khung chat hiểu: đoạn văn, gạch đầu dòng "- ", **đậm** (frontend `chatModel.parseReply`).

const MAX_ROWS = 12;

const money = (v) => `${Math.round(Number(v) || 0).toLocaleString('vi-VN')} đ`;

const dmy = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || '');
};

// "2026-12-06 18:30" → "18:30 06/12/2026"
const when = (s) => {
  const m = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})$/.exec(String(s || ''));
  return m ? `${m[2]} ${dmy(m[1])}` : dmy(s);
};

const plural = (n, word) => `${n} ${word}`;

/** "x · y · z" bỏ phần rỗng. */
const join = (...parts) => parts.filter((p) => p !== null && p !== undefined && p !== '').join(' · ');

/** Danh sách gạch đầu dòng, cắt ở `max` dòng và báo còn bao nhiêu. */
const bullets = (rows, render, max = MAX_ROWS) => {
  const lines = rows.slice(0, max).map((r, i) => `- ${render(r, i)}`);
  if (rows.length > max) lines.push(`- … và ${rows.length - max} mục nữa (xem đầy đủ ở trang gốc).`);
  return lines.join('\n');
};

const block = (...parts) => parts.filter(Boolean).join('\n\n');

// Tài liệu markdown → chữ khung chat đọc được: bỏ dấu ` và tiêu đề con.
const cleanDoc = (s) =>
  String(s || '')
    .replace(/`/g, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^#{1,6}\s+/, ''))
    .join('\n')
    .trim();

const docLookup = (r, notFoundTopic) => {
  if (!r.timThay || !r.doan || !r.doan.length) {
    return block(
      `Mình chưa tìm thấy hướng dẫn khớp câu hỏi này. ${notFoundTopic} có các mục:`,
      bullets(r.cacMucCoSan || [], (t) => t, 30)
    );
  }
  const [first, ...rest] = r.doan;
  return block(
    `**${first.muc}**`,
    cleanDoc(first.noiDung),
    rest.length ? `Mục liên quan: ${rest.map((d) => `**${d.muc}**`).join(', ')}.` : ''
  );
};

const spots = (x) => {
  if (x.conCho == null) return null;
  if (x.conCho <= 0) return x.dangCho ? `hết chỗ, ${x.dangCho} người đang chờ` : 'hết chỗ';
  return x.toiDa != null ? `còn ${x.conCho}/${x.toiDa} chỗ` : `còn ${x.conCho} chỗ`;
};

const fee = (v) => (Number(v) > 0 ? `lệ phí ${money(v)}/người` : 'miễn phí');

const PRESENTERS = {
  tong_quan_hom_nay: (r) =>
    block(
      '**Tổng quan hôm nay**',
      [
        `- Doanh thu: **${money(r.doanhThuHomNay)}**`,
        `- Sân đang có người chơi: **${r.sanDangCoNguoiChoi}/${r.sanDangHoatDong}** sân đang hoạt động (${r.tyLeSanDangChoiPhanTram}%)`,
        `- Tổng số sân: ${r.tongSoSan}`,
        `- Mặt hàng sắp hết: ${r.soMatHangSapHet ? `**${r.soMatHangSapHet}**` : 'không có'}`
      ].join('\n')
    ),

  doanh_thu: (r) => {
    const unit = { daily: 'ngày', weekly: 'tuần', monthly: 'tháng' }[r.gopTheo] || 'kỳ';
    const sources = Object.entries(r.theoNguon || {}).filter(([, v]) => Number(v) !== 0);
    return block(
      `Doanh thu từ ${dmy(r.tuNgay)} đến ${dmy(r.denNgay)}: **${money(r.tongDoanhThu)}** (${plural(r.tongGiaoDich, 'giao dịch')}).`,
      r.theoKy && r.theoKy.length ? `Theo ${unit}:\n${bullets(r.theoKy, (k) => `${dmy(k.ky)}: ${money(k.doanhThu)} (${k.soGiaoDich} giao dịch)`, 14)}` : 'Chưa có giao dịch nào trong khoảng này.',
      sources.length ? `Theo nguồn:\n${bullets(sources, ([k, v]) => `${k.charAt(0).toUpperCase()}${k.slice(1)}: ${money(v)}`)}` : ''
    );
  },

  san_chay_nhieu: (r) =>
    r.san && r.san.length
      ? block('**Sân chạy nhiều nhất** (toàn bộ thời gian):', bullets(r.san, (s, i) => `${i + 1}. ${s.san}: ${s.soPhien} phiên${s.soGioChoi != null ? `, ${s.soGioChoi} giờ chơi` : ''}`, 10))
      : 'Chưa có phiên chơi nào để xếp hạng.',

  mon_ban_chay: (r) =>
    r.mon && r.mon.length
      ? block('**Món bán chạy nhất** (toàn bộ thời gian):', bullets(r.mon, (m, i) => `${i + 1}. ${m.mon}: ${m.soLuongBan} đã bán, ${money(m.doanhThu)}`, 10))
      : 'Chưa bán món nào.',

  // Món sắp hết lên trước và là thứ người hỏi cần; món còn đủ chỉ đếm, trừ khi không có món nào sắp hết.
  ton_kho: (r) => {
    const items = r.matHang || [];
    const line = (i) => `${i.ten}: còn **${i.tonKho}**${i.nguongBaoHet != null ? ` (ngưỡng ${i.nguongBaoHet})` : ''}`;
    const low = items.filter((i) => i.sapHet);
    const enough = items.length - low.length;
    if (low.length) {
      return block(
        `Có **${r.soMatHangSapHet}** món đã chạm ngưỡng báo hết:`,
        bullets(low, line, 15),
        enough ? `${enough} mặt hàng khác còn đủ.` : ''
      );
    }
    if (!items.length) return r.soMatHangSapHet === 0 ? 'Không có món nào sắp hết hàng.' : 'Chưa có dữ liệu tồn kho.';
    return block('Không có món nào sắp hết hàng. Tồn kho hiện tại:', bullets(items, line, 15));
  },

  lich_dat: (r) => {
    if (!r.soLich) return `Ngày ${dmy(r.ngay)} không có lịch đặt nào.`;
    const counts = Object.entries(r.demTheoTrangThai || {}).map(([k, v]) => `${v} ${k}`).join(', ');
    return block(`Ngày ${dmy(r.ngay)} có **${plural(r.soLich, 'lịch đặt')}** (${counts}).`, bullets(r.lich, (b) => `${b.san}: ${b.tu}–${b.den} · ${b.trangThai}`, 15));
  },

  tinh_trang_san: (r) => {
    const list = r.san || [];
    if (!list.length) return 'Chi nhánh chưa có sân nào.';
    const playing = list.filter((s) => s.hienTai === 'đang có người chơi').length;
    return block(
      `**${playing}/${list.length}** sân đang có người chơi.`,
      bullets(list, (s) => `${s.san}: ${s.hienTai}${s.batDauChoiLuc ? ` (từ ${s.batDauChoiLuc})` : ''}`, 20)
    );
  },

  lich_su_phien: (r) => {
    if (!r.soPhien) return `Ngày ${dmy(r.ngay)} chưa có phiên chơi nào đã tính tiền.`;
    const total = (r.phien || []).reduce((s, p) => s + (Number(p.tongTien) || 0), 0);
    return block(
      `Ngày ${dmy(r.ngay)} có **${plural(r.tongSoPhienTrongNgay, 'phiên')}** đã tính tiền, tổng **${money(total)}**${r.tongSoPhienTrongNgay > r.soPhien ? ` (tính trên ${r.soPhien} phiên đầu)` : ''}.`,
      bullets(r.phien, (p) => join(`${p.san}: ${p.batDau || '?'}–${p.ketThuc || '?'}`, p.soPhut != null ? `${p.soPhut} phút` : null, p.tongTien != null ? money(p.tongTien) : null))
    );
  },

  huong_dan_nghiep_vu: (r) => docLookup(r, 'Tài liệu nghiệp vụ'),
  luat_thi_dau: (r) => docLookup(r, 'Luật thi đấu'),

  giai_dang_mo: (r) => {
    if (!r.soGiai) return 'Hiện chưa có giải nào phù hợp. Bạn theo dõi trang Thi đấu để biết khi có giải mới nhé.';
    const open = (r.giai || []).filter((g) => g.dangMoDangKy).length;
    return block(
      `Có **${plural(r.soGiai, 'giải')}**${open ? `, trong đó **${open}** đang nhận đăng ký` : ''}:`,
      bullets(r.giai, (g) =>
        join(
          `**${g.ten}**`,
          g.ngay ? dmy(g.ngay) : null,
          g.noiDung,
          fee(g.lePhiMoiNguoi),
          g.dieuKien,
          g.dangMoDangKy ? `đang nhận đăng ký${spots(g) ? ` (${spots(g)})` : ''}` : g.trangThai
        )
      ),
      open && (r.giai || []).some((g) => g.dangMoDangKy && g.dangKyKemDongDoi) ? 'Giải đánh đôi cặp cố định thì bạn đăng ký kèm đồng đội trong cùng một lần.' : ''
    );
  },

  giao_luu_sap_toi: (r) => {
    if (!r.soBuoi) return 'Hiện chưa có buổi giao lưu nào sắp tới.';
    return block(
      `Có **${plural(r.soBuoi, 'buổi giao lưu')}** sắp tới:`,
      bullets(r.buoi, (b) => join(`**${b.ten}**`, b.batDau ? when(b.batDau) : null, b.hinhThuc, fee(b.lePhiMoiNguoi), b.dangMoDangKy ? `đang nhận đăng ký${spots(b) ? ` (${spots(b)})` : ''}` : 'chưa mở đăng ký'))
    );
  },

  dang_ky_cua_toi: (r) => {
    const t = r.giaiCuaToi || [];
    const s = r.giaoLuuCuaToi || [];
    if (!t.length && !s.length) return 'Bạn chưa đăng ký giải đấu hay buổi giao lưu nào.';
    return block(
      t.length
        ? `**Giải của bạn** (${t.length}):\n${bullets(t, (x) =>
            join(`**${x.ten}**`, x.ngay ? dmy(x.ngay) : null, x.dangKy, x.trangThaiGiai ? `giải ${x.trangThaiGiai}` : null, x.thanhTich ? `thành tích: ${x.thanhTich}` : null, x.tranSapToi ? `${x.tranSapToi} trận sắp tới` : null)
          )}`
        : 'Bạn chưa đăng ký giải nào.',
      s.length
        ? `**Buổi giao lưu của bạn** (${s.length}):\n${bullets(s, (x) => join(`**${x.ten}**`, x.batDau ? when(x.batDau) : null, x.thuTuCho ? `${x.dangKy}, thứ ${x.thuTuCho}` : x.dangKy))}`
        : ''
    );
  },

  diem_trinh_cua_toi: (r) => {
    if (r.canChamTrinh) {
      return block(
        'Bạn **chưa có điểm trình**, nên chưa đăng ký được giải đấu.',
        'Vào **Điểm trình của tôi** → **Tự chấm trình**, trả lời vài câu là có điểm tạm; nhân viên sẽ xác nhận lại ở quầy.'
      );
    }
    const line = (label, v) =>
      v
        ? `- ${label}: **${v.diem}**${v.trinhDo ? ` (${v.trinhDo})` : ''} · ${v.soTranTinhDiem} trận tính điểm · độ tin cậy ${v.doTinCayPhanTram}%${v.tamThoi ? ' · điểm tạm' : ''}${v.daXacNhan ? ' · đã xác nhận' : ''}`
        : `- ${label}: chưa có — cần chấm trình trước khi đăng ký nội dung này`;
    return block(
      '**Điểm trình của bạn**',
      [line('Đánh đơn', r.diemDon), line('Đánh đôi', r.diemDoi)].join('\n'),
      r.daKhaiGioiTinh ? '' : 'Bạn chưa khai giới tính trong hồ sơ — giải nam nữ sẽ cần thông tin này.'
    );
  }
};

/** Một kết quả công cụ → chữ. Lỗi công cụ và công cụ lạ đều có câu dễ hiểu. */
const presentToolResult = (name, result) => {
  if (!result || typeof result !== 'object') return 'Mình chưa lấy được dữ liệu.';
  if (result.loi) return `Mình chưa lấy được dữ liệu: ${String(result.loi).replace(/^Không lấy được dữ liệu:\s*/, '')}`;
  const fn = PRESENTERS[name];
  if (!fn) return 'Mình đã lấy được dữ liệu nhưng chưa trình bày được. Bạn xem ở trang gốc nhé.';
  try {
    return fn(result);
  } catch {
    return 'Mình đã lấy được dữ liệu nhưng chưa trình bày được. Bạn xem ở trang gốc nhé.';
  }
};

/** Nhiều kết quả (một vòng gọi công cụ) → một câu trả lời. */
const presentToolResults = (results) => (results || []).map((r) => presentToolResult(r.name, r.result)).join('\n\n');

module.exports = { presentToolResult, presentToolResults, money, dmy, PRESENTERS };

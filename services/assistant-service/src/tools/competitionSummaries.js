// Rút gọn dữ liệu thi đấu cho trợ lý của KHÁCH (kế hoạch 77, đợt 2) — phần PURE, có test.
// Luật: không đưa tên / số điện thoại của người chơi khác, không id đồng đội; chỉ tên giải, ngày giờ, nội dung, lệ phí,
// số chỗ, trạng thái, và điểm trình của CHÍNH khách.

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const localDateTime = (iso, timezone) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(d)
    .reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
};

const branchName = (ref) => {
  const m = /^bd:branch:(\d+)$/.exec(String(ref || ''));
  return m ? `chi nhánh id ${m[1]}` : null;
};

const TOURNAMENT_STATUS = {
  draft: 'đang soạn',
  open: 'đang nhận đăng ký',
  drawn: 'đã bốc thăm',
  in_progress: 'đang thi đấu',
  finalized: 'đã kết thúc',
  cancelled: 'đã huỷ'
};
const DISCIPLINE = { singles: 'đơn', doubles: 'đôi' };
const GENDER_RULE = { men: 'nam', women: 'nữ', mixed: 'nam nữ', open: 'tự do' };
const FORMAT = { knockout: 'loại trực tiếp', groups_knockout: 'vòng bảng + loại trực tiếp', round_robin: 'vòng tròn' };
const TIER = { club: 'giải CLB', open: 'giải mở rộng', chain: 'giải toàn chuỗi' };

const ratingRuleText = (rr) => {
  if (!rr) return 'không giới hạn điểm trình';
  const parts = [];
  if (rr.min != null) parts.push(`từ ${rr.min}`);
  if (rr.max != null) parts.push(`đến ${rr.max}`);
  const scope = rr.scope === 'player' ? 'mỗi người' : rr.scope === 'team' ? 'tổng / trung bình của cặp' : rr.scope || '';
  return parts.length ? `điểm trình ${parts.join(' ')}${scope ? ` (${scope})` : ''}` : 'không giới hạn điểm trình';
};

const tournament = (t) => {
  const reg = t.registration || {};
  const needsPartner = t.discipline === 'doubles' && t.pairingMode === 'fixed';
  return {
    id: t.id,
    ten: t.name,
    chiNhanh: branchName(t.organizerRef),
    ngay: t.startsOn || null,
    gio: t.startTime || null,
    loaiGiai: TIER[t.tier] || t.tier || null,
    noiDung: `${DISCIPLINE[t.discipline] || t.discipline} ${GENDER_RULE[t.genderRule] || t.genderRule || ''}`.trim(),
    theThuc: FORMAT[t.format] || t.format || null,
    dangKyKemDongDoi: needsPartner,
    dieuKien: ratingRuleText(t.ratingRule),
    lePhiMoiNguoi: num(t.entryFee),
    trangThai: TOURNAMENT_STATUS[t.status] || t.status,
    dangMoDangKy: Boolean(reg.open),
    daDangKy: reg.registered == null ? null : num(reg.registered),
    dangCho: reg.waitlisted == null ? null : num(reg.waitlisted),
    toiDa: reg.maxEntries == null ? null : num(reg.maxEntries),
    conCho: reg.spotsLeft == null ? null : num(reg.spotsLeft),
    tinhDiemTrinh: Boolean(t.rated),
    trang: `/thi-dau/giai/${t.id}`
  };
};

const tournaments = (data, { onlyOpen, includeFinished }) => {
  const items = ((data && data.items) || []).map(tournament);
  const list = items.filter((t) => (onlyOpen ? t.dangMoDangKy : true)).filter((t) => (includeFinished ? true : !['đã kết thúc', 'đã huỷ'].includes(t.trangThai)));
  list.sort((a, b) => String(a.ngay || '').localeCompare(String(b.ngay || '')));
  return { soGiai: list.length, giai: list.slice(0, 20), biCat: list.length > 20 };
};

const SESSION_STATUS = { open: 'đang mở', closed: 'đã đóng', cancelled: 'đã huỷ' };
const SESSION_FORMAT = { singles: 'đánh đơn', doubles: 'đánh đôi' };

const session = (s, timezone) => {
  const su = s.signup || {};
  return {
    id: s.id,
    ten: s.name,
    chiNhanh: branchName(s.organizerRef),
    batDau: localDateTime(s.startsAt, timezone),
    hinhThuc: SESSION_FORMAT[s.format] || s.format || null,
    lePhiMoiNguoi: num(s.entryFee),
    trangThai: SESSION_STATUS[s.status] || s.status,
    dangMoDangKy: Boolean(su.open),
    daDangKy: su.registered == null ? null : num(su.registered),
    dangCho: su.waitlisted == null ? null : num(su.waitlisted),
    toiDa: su.maxPlayers == null ? null : num(su.maxPlayers),
    conCho: su.spotsLeft == null ? null : num(su.spotsLeft),
    dangCoMat: s.players && s.players.present != null ? num(s.players.present) : null,
    tinhDiemTrinh: Boolean(s.rated),
    trang: `/thi-dau/giao-luu/${s.id}`
  };
};

const sessions = (data, timezone, { now = new Date(), includePast = false } = {}) => {
  const items = ((data && data.items) || []).map((s) => ({ raw: s, v: session(s, timezone) }));
  const list = items
    .filter(({ raw }) => includePast || (raw.status === 'open' && (!raw.startsAt || new Date(raw.startsAt).getTime() > now.getTime() - 6 * 3600000)))
    .map(({ v }) => v)
    .sort((a, b) => String(a.batDau || '').localeCompare(String(b.batDau || '')));
  return { soBuoi: list.length, buoi: list.slice(0, 20), biCat: list.length > 20 };
};

const ENTRY_STATUS = { registered: 'đã đăng ký', confirmed: 'đã xác nhận', waitlisted: 'đang trong danh sách chờ', withdrawn: 'đã rút', held: 'đang giữ chỗ chờ thanh toán' };

const myEntries = (tData, sData, timezone) => ({
  giaiCuaToi: ((tData && tData.items) || []).map((x) => ({
    ten: x.tournament && x.tournament.name,
    ngay: x.tournament && x.tournament.startsOn,
    trangThaiGiai: x.tournament && (TOURNAMENT_STATUS[x.tournament.status] || x.tournament.status),
    dangKy: ENTRY_STATUS[x.entryStatus] || x.entryStatus,
    coDongDoi: Boolean(x.partnerPlayerId),
    tranSapToi: num(x.upcomingMatches),
    tranDaDau: num(x.playedMatches),
    thanhTich: x.placement ? x.placement.label || `hạng ${x.placement.from}${x.placement.to !== x.placement.from ? `–${x.placement.to}` : ''}` : null,
    trang: x.tournament ? `/thi-dau/giai/${x.tournament.id}` : null
  })),
  giaoLuuCuaToi: ((sData && sData.items) || []).map((x) => ({
    ten: x.session && x.session.name,
    batDau: x.session && localDateTime(x.session.startsAt, timezone),
    dangKy: x.signup && (x.signup.status === 'waitlisted' ? 'đang trong danh sách chờ' : 'đã giữ chỗ'),
    thuTuCho: x.signup ? x.signup.waitlistPosition : null,
    trang: x.session ? `/thi-dau/giao-luu/${x.session.id}` : null
  }))
});

const ratingView = (r) =>
  r
    ? {
        diem: num(r.rating),
        trinhDo: r.level || null,
        soTranTinhDiem: num(r.ratedMatches),
        doTinCayPhanTram: num(r.reliability),
        tamThoi: Boolean(r.provisional),
        daXacNhan: Boolean(r.verified)
      }
    : null;

const myRating = (me) => {
  const ratings = (me && me.ratings) || {};
  const out = {
    diemDon: ratingView(ratings.singles),
    diemDoi: ratingView(ratings.doubles),
    daKhaiGioiTinh: Boolean(me && me.gender)
    // Cố ý KHÔNG có tên, số điện thoại, năm sinh của chính khách — trợ lý không cần.
  };
  out.canChamTrinh = !out.diemDon && !out.diemDoi;
  return out;
};

module.exports = { tournaments, sessions, myEntries, myRating, tournament, session, localDateTime, ratingRuleText };

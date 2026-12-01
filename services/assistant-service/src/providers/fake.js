// Adapter giả: test và chạy thử giao diện không cần khoá (cấm ở production — config.js).
// `script(input)` trả { text } hoặc { toolCalls } cho từng lần gọi; không truyền thì dùng kịch bản mặc định:
// lần đầu gọi công cụ đầu tiên khớp từ khoá trong câu hỏi, lần sau trình bày kết quả công cụ thành chữ đọc được
// (tools/present.js — cũng là thứ lõi dùng khi model thật trả câu rỗng).
const { presentToolResults } = require('../tools/present');

const FAKE_NOTE = '(Chế độ chạy thử: câu trả lời soạn tự động từ dữ liệu, chưa dùng AI.)';

const KEYWORDS = [
  [/doanh thu/i, 'doanh_thu'],
  [/tồn kho|sắp hết|hết hàng/i, 'ton_kho'],
  [/lịch đặt|đặt sân|booking/i, 'lich_dat'],
  [/sân.*(đang|trống|tình trạng)|tình trạng sân/i, 'tinh_trang_san'],
  [/tổng quan|hôm nay/i, 'tong_quan_hom_nay'],
  [/làm sao|thế nào|cách|quy trình|hướng dẫn/i, 'huong_dan_nghiep_vu'],
  // Đợt 2 (khách) — chỉ khớp khi vai trò có công cụ đó.
  [/điểm trình/i, 'diem_trinh_cua_toi'],
  [/của tôi|tôi đã đăng ký/i, 'dang_ky_cua_toi'],
  [/rút|lệ phí|giữ chỗ|luật|không đăng ký được|vì sao/i, 'luat_thi_dau'],
  [/giao lưu/i, 'giao_luu_sap_toi'],
  [/giải/i, 'giai_dang_mo']
];

const defaultScript = ({ messages, tools }) => {
  const last = messages[messages.length - 1];
  if (last.role === 'tool') {
    return { text: `${presentToolResults(last.results)}\n\n${FAKE_NOTE}` };
  }
  const names = new Set(tools.map((t) => t.name));
  for (const [re, name] of KEYWORDS) {
    if (re.test(last.text || '') && names.has(name)) {
      let args = {};
      if (['huong_dan_nghiep_vu', 'luat_thi_dau'].includes(name)) args = { chuDe: last.text.slice(0, 80) };
      if (name === 'ton_kho' && /sắp hết|hết hàng/i.test(last.text)) args = { chiSapHet: true };
      return { toolCalls: [{ id: 'fake_1', name, args }] };
    }
  }
  const hint = names.has('giai_dang_mo') ? 'giải đấu, buổi giao lưu, đăng ký hoặc điểm trình của bạn' : 'doanh thu, tồn kho, lịch đặt hoặc cách làm một nghiệp vụ';
  return { text: `Mình chưa hiểu câu hỏi. Bạn thử hỏi về ${hint} nhé.\n\n${FAKE_NOTE}` };
};

const createFakeProvider = ({ script = defaultScript } = {}) => {
  const calls = [];
  return {
    name: 'fake',
    model: 'fake',
    calls,
    async generate(input) {
      calls.push(JSON.parse(JSON.stringify(input)));
      const out = await script(input, calls.length);
      if (out instanceof Error) throw out;
      const toolCalls = out.toolCalls || [];
      return {
        text: out.text || '',
        toolCalls,
        usage: out.usage || { input: 100, output: 20 },
        raw: null
      };
    }
  };
};

module.exports = { createFakeProvider, defaultScript };

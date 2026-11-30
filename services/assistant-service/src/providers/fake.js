// Adapter giả: test và chạy thử giao diện không cần khoá (cấm ở production — config.js).
// `script(input)` trả { text } hoặc { toolCalls } cho từng lần gọi; không truyền thì dùng kịch bản mặc định:
// lần đầu gọi công cụ đầu tiên khớp từ khoá trong câu hỏi, lần sau tóm tắt kết quả công cụ thành chữ.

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
    const r = last.results[0];
    return { text: `(Trợ lý thử nghiệm) Kết quả từ công cụ ${r.name}:\n\n${JSON.stringify(r.result).slice(0, 600)}` };
  }
  const names = new Set(tools.map((t) => t.name));
  for (const [re, name] of KEYWORDS) {
    if (re.test(last.text || '') && names.has(name)) {
      const args = ['huong_dan_nghiep_vu', 'luat_thi_dau'].includes(name) ? { chuDe: last.text.slice(0, 80) } : {};
      return { toolCalls: [{ id: 'fake_1', name, args }] };
    }
  }
  return { text: '(Trợ lý thử nghiệm) Mình chưa hiểu câu hỏi. Thử hỏi về doanh thu, tồn kho, lịch đặt hoặc cách làm một nghiệp vụ.' };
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

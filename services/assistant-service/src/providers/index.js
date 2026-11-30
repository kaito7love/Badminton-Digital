// Lớp chuyển đổi nhà cung cấp AI (kế hoạch 77, Q10). Lõi trợ lý chỉ biết giao diện chung dưới đây; mỗi nhà cung cấp là
// một adapter. Thêm Claude / OpenAI sau này = thêm một file + một dòng trong `createProvider`, không sửa lõi.
//
// Hội thoại nội bộ (mảng `messages`):
//   { role: 'user', text }
//   { role: 'assistant', text, toolCalls: [{ id, name, args }], raw? }   — raw: nội dung gốc của nhà cung cấp, gửi lại nguyên
//                                                                          trong cùng một lượt (Gemini cần chữ ký suy nghĩ)
//   { role: 'tool', results: [{ id, name, result }] }
//
// provider.generate({ system, messages, tools: [{ name, description, parameters }] })
//   → { text, toolCalls: [{ id, name, args }], usage: { input, output }, raw }
// Lỗi: ProviderQuotaError (nhà cung cấp trả 429 — hết lượt free), ProviderError (mọi lỗi khác).

class ProviderError extends Error {
  constructor(message, { status } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

class ProviderQuotaError extends ProviderError {
  constructor(message) {
    super(message, { status: 429 });
    this.name = 'ProviderQuotaError';
  }
}

const createProvider = (aiConfig, deps = {}) => {
  if (aiConfig.provider === 'gemini') return require('./gemini').createGeminiProvider(aiConfig, deps);
  if (aiConfig.provider === 'fake') return require('./fake').createFakeProvider(deps);
  throw new Error(`Không có adapter cho nhà cung cấp "${aiConfig.provider}"`);
};

module.exports = { createProvider, ProviderError, ProviderQuotaError };

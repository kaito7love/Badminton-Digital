// Adapter Gemini (kế hoạch 77, Q2: gói free, chỉ với dữ liệu demo). Dùng SDK chính thức @google/genai.
// Chỉ khai báo công cụ (function declarations) — KHÔNG để SDK tự chạy công cụ; vòng gọi công cụ nằm trong lõi (core/loop.js).
const { ProviderError, ProviderQuotaError } = require('./index');

// Chuyển hội thoại nội bộ → `contents` của Gemini. Phần pure, có test.
const toGeminiContents = (messages) =>
  messages.map((m) => {
    if (m.role === 'user') return { role: 'user', parts: [{ text: m.text }] };
    if (m.role === 'assistant') {
      // Trong cùng một lượt có gọi công cụ: gửi lại NGUYÊN nội dung model đã trả (giữ chữ ký suy nghĩ của các model mới).
      if (m.raw) return m.raw;
      const parts = [];
      if (m.text) parts.push({ text: m.text });
      for (const c of m.toolCalls || []) parts.push({ functionCall: { id: c.id, name: c.name, args: c.args || {} } });
      return { role: 'model', parts };
    }
    if (m.role === 'tool') {
      return {
        role: 'user',
        parts: m.results.map((r) => ({ functionResponse: { id: r.id, name: r.name, response: { result: r.result } } }))
      };
    }
    throw new Error(`role lạ: ${m.role}`);
  });

const toGeminiTools = (tools) =>
  tools.length
    ? [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }]
    : undefined;

// Đọc response của SDK → dạng chung. Phần pure, có test (response giả cùng hình).
const fromGeminiResponse = (response) => {
  const candidate = (response.candidates || [])[0] || {};
  const content = candidate.content || { role: 'model', parts: [] };
  const parts = content.parts || [];
  const text = parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
  const toolCalls = parts
    .filter((p) => p.functionCall && p.functionCall.name)
    .map((p, i) => ({ id: p.functionCall.id || `call_${i + 1}`, name: p.functionCall.name, args: p.functionCall.args || {} }));
  const u = response.usageMetadata || {};
  return {
    text,
    toolCalls,
    usage: {
      input: u.promptTokenCount || 0,
      output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0)
    },
    finishReason: candidate.finishReason || null,
    raw: { role: content.role || 'model', parts }
  };
};

const createGeminiProvider = (aiConfig, { client } = {}) => {
  let ai = client;
  const getClient = () => {
    if (!ai) {
      const { GoogleGenAI } = require('@google/genai');
      ai = new GoogleGenAI({ apiKey: aiConfig.apiKey });
    }
    return ai;
  };

  return {
    name: 'gemini',
    model: aiConfig.model,
    async generate({ system, messages, tools }) {
      let response;
      try {
        response = await getClient().models.generateContent({
          model: aiConfig.model,
          contents: toGeminiContents(messages),
          config: {
            systemInstruction: system,
            tools: toGeminiTools(tools),
            temperature: 0.2,
            httpOptions: { timeout: aiConfig.timeoutMs }
          }
        });
      } catch (err) {
        const status = err && (err.status || err.code);
        if (status === 429) throw new ProviderQuotaError('Nhà cung cấp AI báo hết lượt (429).');
        throw new ProviderError(`Gọi Gemini lỗi${status ? ` (${status})` : ''}.`, { status });
      }
      return fromGeminiResponse(response);
    }
  };
};

module.exports = { createGeminiProvider, toGeminiContents, toGeminiTools, fromGeminiResponse };

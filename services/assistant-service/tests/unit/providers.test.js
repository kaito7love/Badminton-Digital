const { toGeminiContents, toGeminiTools, fromGeminiResponse, createGeminiProvider } = require('../../src/providers/gemini');
const { ProviderError, ProviderQuotaError, createProvider } = require('../../src/providers');

describe('Gemini: chuyển đổi định dạng', () => {
  test('hội thoại nội bộ → contents (functionCall / functionResponse đúng id, tên)', () => {
    const contents = toGeminiContents([
      { role: 'user', text: 'Hôm nay?' },
      { role: 'assistant', text: '', toolCalls: [{ id: 'c1', name: 'lich_dat', args: { ngay: '2026-12-01' } }] },
      { role: 'tool', results: [{ id: 'c1', name: 'lich_dat', result: { soLich: 2 } }] }
    ]);
    expect(contents).toEqual([
      { role: 'user', parts: [{ text: 'Hôm nay?' }] },
      { role: 'model', parts: [{ functionCall: { id: 'c1', name: 'lich_dat', args: { ngay: '2026-12-01' } } }] },
      { role: 'user', parts: [{ functionResponse: { id: 'c1', name: 'lich_dat', response: { result: { soLich: 2 } } } }] }
    ]);
  });

  test('trong cùng lượt: gửi lại NGUYÊN nội dung gốc của model (giữ chữ ký suy nghĩ)', () => {
    const raw = { role: 'model', parts: [{ functionCall: { name: 'x', args: {} }, thoughtSignature: 'abc' }] };
    expect(toGeminiContents([{ role: 'assistant', toolCalls: [], raw }])[0]).toBe(raw);
  });

  test('công cụ → functionDeclarations với JSON Schema; không có công cụ → undefined', () => {
    const t = [{ name: 'a', description: 'd', parameters: { type: 'object', properties: {}, required: [], additionalProperties: false } }];
    expect(toGeminiTools(t)).toEqual([{ functionDeclarations: [{ name: 'a', description: 'd', parametersJsonSchema: t[0].parameters }] }]);
    expect(toGeminiTools([])).toBeUndefined();
  });

  test('response → chữ (bỏ phần suy nghĩ), lời gọi công cụ, token', () => {
    const out = fromGeminiResponse({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            role: 'model',
            parts: [{ text: 'nghĩ…', thought: true }, { text: 'Có ' }, { text: '2 lịch.' }, { functionCall: { name: 'ton_kho', args: { chiSapHet: true } } }]
          }
        }
      ],
      usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 30, thoughtsTokenCount: 70 }
    });
    expect(out.text).toBe('Có 2 lịch.');
    expect(out.toolCalls).toEqual([{ id: 'call_1', name: 'ton_kho', args: { chiSapHet: true } }]);
    expect(out.usage).toEqual({ input: 800, output: 100 });
  });

  test('response rỗng không làm sập', () => {
    expect(fromGeminiResponse({})).toMatchObject({ text: '', toolCalls: [], usage: { input: 0, output: 0 } });
  });
});

describe('Gemini: lỗi của nhà cung cấp', () => {
  const withError = (status) =>
    createGeminiProvider(
      { model: 'm', apiKey: 'k', timeoutMs: 1000 },
      { client: { models: { generateContent: async () => { const e = new Error('x'); e.status = status; throw e; } } } }
    );

  test('429 → ProviderQuotaError (hết lượt free)', async () => {
    await expect(withError(429).generate({ system: 's', messages: [{ role: 'user', text: 'a' }], tools: [] })).rejects.toBeInstanceOf(ProviderQuotaError);
  });

  test('lỗi khác → ProviderError, không lộ chi tiết', async () => {
    const err = await withError(500).generate({ system: 's', messages: [{ role: 'user', text: 'a' }], tools: [] }).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err).not.toBeInstanceOf(ProviderQuotaError);
    expect(err.message).toBe('Gọi Gemini lỗi (500).');
  });

  test('gửi đúng model, system, công cụ; không để SDK tự chạy công cụ', async () => {
    let req;
    const p = createGeminiProvider({ model: 'gemini-x', apiKey: 'k', timeoutMs: 1234 }, { client: { models: { generateContent: async (r) => { req = r; return {}; } } } });
    await p.generate({ system: 'luật', messages: [{ role: 'user', text: 'a' }], tools: [{ name: 't', description: 'd', parameters: { type: 'object' } }] });
    expect(req.model).toBe('gemini-x');
    expect(req.config.systemInstruction).toBe('luật');
    expect(req.config.httpOptions).toEqual({ timeout: 1234 });
    expect(req.config.tools[0].functionDeclarations[0].name).toBe('t');
  });
});

test('createProvider: nhà cung cấp lạ → lỗi', () => {
  expect(() => createProvider({ provider: 'openai' })).toThrow(/Không có adapter/);
  expect(createProvider({ provider: 'fake' }).name).toBe('fake');
});

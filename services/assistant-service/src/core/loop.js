// Vòng gọi công cụ (kế hoạch 77 §5). Nằm trong lõi, không trong adapter, để mọi nhà cung cấp dùng chung luật:
//   - mỗi lần gọi model phải giữ được một lượt trong trần ngày của cả trợ lý (usage.reserveModelCall);
//   - tối đa `maxToolSteps` vòng gọi công cụ, mỗi vòng tối đa 4 công cụ;
//   - lỗi công cụ không làm sập lượt — trả về cho model dạng { loi } để nó nói lại cho người dùng.
const { toolsForRole, runTool } = require('../tools/registry');
const { presentToolResults } = require('../tools/present');

class BudgetExceededError extends Error {
  constructor() {
    super('Trợ lý đã hết lượt hôm nay.');
    this.name = 'BudgetExceededError';
  }
}

const MAX_CALLS_PER_STEP = 4;
const TOO_MANY_STEPS =
  'Câu hỏi này cần tra quá nhiều bước. Bạn hỏi cụ thể hơn giúp mình (ví dụ một khoảng ngày hoặc một loại số liệu) nhé.';
const EMPTY_REPLY = 'Mình chưa trả lời được câu này. Bạn thử hỏi lại theo cách khác nhé.';

/** Lịch sử từ trình duyệt → hội thoại nội bộ: chỉ giữ N lượt cuối và tối đa `maxChars` ký tự, bắt đầu bằng câu của người dùng. */
const trimHistory = (history, { maxTurns, maxChars }) => {
  const items = (history || []).filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim());
  let picked = items.slice(-maxTurns * 2);
  let total = 0;
  const out = [];
  for (let i = picked.length - 1; i >= 0; i -= 1) {
    total += picked[i].text.length;
    if (total > maxChars) break;
    out.unshift({ role: picked[i].role, text: picked[i].text });
  }
  picked = out;
  while (picked.length && picked[0].role !== 'user') picked.shift();
  return picked;
};

const runChat = async ({ provider, usage, limits, system, role, ctx, app, today, timezone, history, message }) => {
  const messages = [...trimHistory(history, { maxTurns: limits.maxHistoryTurns, maxChars: limits.maxHistoryChars }), { role: 'user', text: message }];
  const tools = toolsForRole(role);
  const toolsUsed = [];
  const links = [];
  const tokens = { input: 0, output: 0 };
  let modelCalls = 0;

  for (let step = 0; step <= limits.maxToolSteps; step += 1) {
    if (!(await usage.reserveModelCall(limits.dailyModelCalls))) throw new BudgetExceededError();
    modelCalls += 1;
    const out = await provider.generate({ system, messages, tools });
    tokens.input += out.usage.input || 0;
    tokens.output += out.usage.output || 0;
    await usage.addTokens(out.usage.input || 0, out.usage.output || 0);

    if (!out.toolCalls.length) {
      // Model đã gọi công cụ nhưng trả câu rỗng (có gặp ở model thật): đưa dữ liệu đã lấy, trình bày sẵn, thay vì "chưa trả lời được".
      const prev = messages[messages.length - 1];
      const fallback = prev && prev.role === 'tool' ? presentToolResults(prev.results) : '';
      return { reply: (out.text && out.text.trim()) || fallback || EMPTY_REPLY, links, toolsUsed, modelCalls, tokens };
    }
    if (step === limits.maxToolSteps) break;

    const calls = out.toolCalls.slice(0, MAX_CALLS_PER_STEP);
    messages.push({ role: 'assistant', text: out.text, toolCalls: calls, raw: out.toolCalls.length > MAX_CALLS_PER_STEP ? null : out.raw });
    const results = await Promise.all(
      calls.map(async (c) => {
        const r = await runTool({ name: c.name, args: c.args, role, app, ctx, today, timezone });
        toolsUsed.push({ name: c.name, ok: r.ok });
        if (r.ok && r.link && !links.includes(r.link)) links.push(r.link);
        return { id: c.id, name: c.name, result: r.result };
      })
    );
    messages.push({ role: 'tool', results });
  }
  return { reply: TOO_MANY_STEPS, links, toolsUsed, modelCalls, tokens };
};

module.exports = { runChat, trimHistory, BudgetExceededError, MAX_CALLS_PER_STEP };

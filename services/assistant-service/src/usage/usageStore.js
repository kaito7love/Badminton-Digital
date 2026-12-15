// Bộ đếm lượt (kế hoạch 77, Q3). Hai bản cùng giao diện:
//  - createSqlUsageStore: DB riêng của trợ lý (dùng thật);
//  - createMemoryUsageStore: trong bộ nhớ (test, chạy thử không DB).
// "Giữ chỗ" một lượt là MỘT câu UPDATE có điều kiện `< trần` → hai request cùng lúc không vượt trần được.

const dayKey = (date, timezone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

const affected = (result) => {
  // mysql2 qua Sequelize: query không truyền `type` trả [ResultSetHeader, ResultSetHeader].
  const head = Array.isArray(result) ? result[0] : result;
  if (head && typeof head.affectedRows === 'number') return head.affectedRows;
  if (Array.isArray(result) && typeof result[1] === 'number') return result[1];
  return 0;
};

const createSqlUsageStore = ({ sequelize, timezone, now = () => new Date() }) => {
  const q = (sql, replacements) => sequelize.query(sql, { replacements });
  const today = () => dayKey(now(), timezone);

  return {
    today,
    /** Giữ một tin nhắn cho người dùng; false = đã chạm trần ngày của người đó. */
    async reserveUserMessage(userId, limit) {
      const day = today();
      await q('INSERT IGNORE INTO usage_user (day, user_id, messages) VALUES (?, ?, 0)', [day, userId]);
      const res = await q(
        'UPDATE usage_user SET messages = messages + 1, updated_at = CURRENT_TIMESTAMP WHERE day = ? AND user_id = ? AND messages < ?',
        [day, userId, limit]
      );
      if (affected(res) !== 1) return false;
      await q('INSERT INTO usage_daily (day, messages) VALUES (?, 1) ON DUPLICATE KEY UPDATE messages = messages + 1', [day]);
      return true;
    },
    /** Giữ một lần gọi model trong trần chung của cả trợ lý; false = hết lượt hôm nay. */
    async reserveModelCall(limit) {
      const day = today();
      await q('INSERT IGNORE INTO usage_daily (day) VALUES (?)', [day]);
      const res = await q(
        'UPDATE usage_daily SET model_calls = model_calls + 1, updated_at = CURRENT_TIMESTAMP WHERE day = ? AND model_calls < ?',
        [day, limit]
      );
      return affected(res) === 1;
    },
    async addTokens(input, output) {
      const day = today();
      await q(
        'INSERT INTO usage_daily (day, input_tokens, output_tokens) VALUES (?, ?, ?) ' +
          'ON DUPLICATE KEY UPDATE input_tokens = input_tokens + VALUES(input_tokens), output_tokens = output_tokens + VALUES(output_tokens)',
        [day, Math.max(0, input | 0), Math.max(0, output | 0)]
      );
    },
    async snapshot() {
      const day = today();
      const [rows] = await q('SELECT model_calls, messages, input_tokens, output_tokens FROM usage_daily WHERE day = ?', [day]);
      const r = rows[0] || {};
      return {
        day,
        modelCalls: Number(r.model_calls || 0),
        messages: Number(r.messages || 0),
        inputTokens: Number(r.input_tokens || 0),
        outputTokens: Number(r.output_tokens || 0)
      };
    },
    /** Xoá dòng cũ hơn `days` ngày (chạy định kỳ). */
    async purgeOld(days = 30) {
      const cutoff = dayKey(new Date(now().getTime() - days * 86400000), timezone);
      await q('DELETE FROM usage_user WHERE day < ?', [cutoff]);
      await q('DELETE FROM usage_daily WHERE day < ?', [cutoff]);
    },
    async ping() {
      await sequelize.authenticate();
    }
  };
};

const createMemoryUsageStore = ({ timezone = 'Asia/Ho_Chi_Minh', now = () => new Date() } = {}) => {
  const daily = new Map();
  const users = new Map();
  const today = () => dayKey(now(), timezone);
  const row = (day) => {
    if (!daily.has(day)) daily.set(day, { modelCalls: 0, messages: 0, inputTokens: 0, outputTokens: 0 });
    return daily.get(day);
  };
  return {
    today,
    async reserveUserMessage(userId, limit) {
      const day = today();
      const key = `${day}:${userId}`;
      const n = users.get(key) || 0;
      if (n >= limit) return false;
      users.set(key, n + 1);
      row(day).messages += 1;
      return true;
    },
    async reserveModelCall(limit) {
      const r = row(today());
      if (r.modelCalls >= limit) return false;
      r.modelCalls += 1;
      return true;
    },
    async addTokens(input, output) {
      const r = row(today());
      r.inputTokens += Math.max(0, input | 0);
      r.outputTokens += Math.max(0, output | 0);
    },
    async snapshot() {
      const day = today();
      return { day, ...row(day) };
    },
    async purgeOld() {},
    async ping() {}
  };
};

module.exports = { createSqlUsageStore, createMemoryUsageStore, dayKey };

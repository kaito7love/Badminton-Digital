// Tra tài liệu nghiệp vụ (knowledge/nghiep-vu.md) theo mục "## ". Tìm theo từ khoá đã bỏ dấu — đủ cho vài chục mục,
// không cần vector DB. Phần pure (parseSections, scoreSections) có test.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'knowledge');
const MAX_SECTION_CHARS = 3500;

const fold = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

const STOP = new Set(['la', 'va', 'cua', 'cho', 'thi', 'the', 'nao', 'sao', 'lam', 'nhu', 'khi', 'co', 'khong', 'duoc', 'mot', 'nhung', 'cac', 'de', 'o', 'tai', 've', 'voi', 'toi', 'minh', 'ban', 'gi', 'can', 'muon', 'cach']);

const terms = (s) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

const parseSections = (markdown) => {
  const sections = [];
  let current = null;
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^##\s+(.+)$/.exec(line);
    if (m) {
      current = { title: m[1].trim(), body: [] };
      sections.push(current);
    } else if (current) {
      current.body.push(line);
    }
  }
  return sections.map((s) => ({ title: s.title, body: s.body.join('\n').trim() }));
};

// Khớp theo TỪ (không theo chuỗi con: "tiet" không được khớp "chi tiết"), trọng số theo độ hiếm của từ (từ có ở mọi mục
// như "san" gần như không tính), cụm hai từ liền nhau được cộng thêm. Một mục chỉ được coi là khớp khi chứa ít nhất
// min(2, số từ của câu hỏi) từ khác nhau — "thời tiết" không được kéo ra mục có chữ "thời gian".
const scoreSections = (sections, query) => {
  const q = [...new Set(terms(query))];
  if (!q.length) return [];
  const docs = sections.map((s) => {
    const titleWords = terms(s.title);
    const bodyWords = terms(s.body);
    return { s, title: new Set(titleWords), all: new Set([...titleWords, ...bodyWords]), text: ` ${[...titleWords, ...bodyWords].join(' ')} ` };
  });
  const n = docs.length;
  const idf = (w) => Math.log((n + 1) / (docs.filter((d) => d.all.has(w)).length + 0.5));
  const qTerms = terms(query);
  const bigrams = qTerms.slice(1).map((w, i) => `${qTerms[i]} ${w}`);
  const need = Math.min(2, q.length);
  return docs
    .map((d) => {
      let score = 0;
      let matched = 0;
      for (const w of q) {
        if (!d.all.has(w)) continue;
        matched += 1;
        score += idf(w) * (d.title.has(w) ? 3 : 1);
      }
      for (const b of bigrams) if (d.text.includes(` ${b} `)) score += 2;
      return { ...d.s, score, matched };
    })
    .filter((d) => d.matched >= need && d.score > 0)
    .sort((a, b) => b.score - a.score);
};

const cache = new Map();
const loadSections = (file) => {
  if (!cache.has(file)) cache.set(file, parseSections(fs.readFileSync(path.join(DIR, file), 'utf8')));
  return cache.get(file);
};

const lookupIn = (sections, query) => {
  const hits = scoreSections(sections, query).slice(0, 2);
  return {
    timThay: hits.length > 0,
    doan: hits.map((h) => ({ muc: h.title, noiDung: h.body.slice(0, MAX_SECTION_CHARS) })),
    // Để model biết tài liệu có những mục nào, hỏi lại đúng mục khi không khớp.
    cacMucCoSan: sections.map((s) => s.title)
  };
};

/** Tài liệu nghiệp vụ cho nhân viên (đợt 1). */
const lookupGuide = (query, sections = loadSections('nghiep-vu.md')) => lookupIn(sections, query);
/** Luật thi đấu cho khách (đợt 2). */
const lookupCompetitionRules = (query, sections = loadSections('thi-dau.md')) => lookupIn(sections, query);

module.exports = { lookupGuide, lookupCompetitionRules, parseSections, scoreSections, fold, terms };

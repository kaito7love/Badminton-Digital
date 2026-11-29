#!/usr/bin/env node
// Kế hoạch 70 (P3): in bảng coverage từ một file coverage-summary.json (Jest/Vitest, reporter `json-summary`) ra
// trang tóm tắt của job (GITHUB_STEP_SUMMARY) và ra log. Chỉ báo số, không chặn: không đặt ngưỡng.
// Dùng: node .github/scripts/coverage-summary.js "<tiêu đề>" <đường dẫn coverage-summary.json>
'use strict';
const fs = require('fs');

const [title, file] = process.argv.slice(2);
if (!title || !file) {
  console.error('Dùng: coverage-summary.js "<tiêu đề>" <coverage-summary.json>');
  process.exit(2);
}

let total;
try {
  total = JSON.parse(fs.readFileSync(file, 'utf8')).total;
} catch (err) {
  // Test đỏ trước khi kịp ghi file: bước test đã báo lỗi rồi, ở đây chỉ ghi chú, không làm job đỏ thêm lần nữa.
  console.log(`Không đọc được ${file}: ${err.message}`);
  process.exit(0);
}

const rows = [
  ['Dòng (lines)', total.lines],
  ['Câu lệnh (statements)', total.statements],
  ['Hàm (functions)', total.functions],
  ['Nhánh (branches)', total.branches]
];
const markdown = [
  `### Coverage — ${title}`,
  '',
  '| Chỉ số | % | Đã chạy / tổng |',
  '|---|---:|---:|',
  ...rows.map(([name, m]) => `| ${name} | ${m.pct}% | ${m.covered} / ${m.total} |`),
  ''
].join('\n');

console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);

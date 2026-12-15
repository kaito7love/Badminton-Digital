import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

// Kế hoạch 80 đợt 5: quét mã nguồn giao diện để các lỗi đã sửa không quay lại.
const SRC = __dirname;
const files = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(jsx|js)$/.test(name) && !/\.test\./.test(name)) files.push(p);
  }
};
walk(SRC);
const jsx = files.filter((f) => f.endsWith('.jsx'));
const rel = (f) => path.relative(SRC, f).replace(/\\/g, '/');
const EMO = /\p{Extended_Pictographic}/u;
const stripComments = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '');

describe('không dùng emoji làm icon trong nút (kế hoạch 80)', () => {
  test('không có emoji bên trong <button>…</button>', () => {
    const hits = [];
    for (const f of jsx) {
      const s = stripComments(fs.readFileSync(f, 'utf8'));
      for (const m of s.matchAll(/<button\b[\s\S]*?<\/button>/g)) if (EMO.test(m[0])) hits.push(`${rel(f)}: ${m[0].replace(/\s+/g, ' ').slice(0, 80)}`);
      // Emoji lấy từ dữ liệu rồi in ra chữ trong nút (vd `{lookFor(x).icon}`): quét tĩnh không thấy ký tự, nên chặn cách in.
      for (const m of s.matchAll(/<button\b[\s\S]*?<\/button>/g)) if (/\.icon\}/.test(m[0])) hits.push(`${rel(f)}: in .icon trong nút`);
    }
    expect(hits).toEqual([]);
  });

  test('không có emoji trong aria-label', () => {
    const hits = [];
    for (const f of jsx) {
      const s = fs.readFileSync(f, 'utf8');
      for (const m of s.matchAll(/aria-label=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g)) if (EMO.test(m[1] || m[2] || m[3] || '')) hits.push(`${rel(f)}: ${m[0]}`);
    }
    expect(hits).toEqual([]);
  });
});

describe('không dùng emoji làm icon trong dữ liệu menu / tab (kế hoạch 80)', () => {
  // Ngoại lệ có lý do: utils/shop.js — hình minh hoạ thay ảnh khi sản phẩm chưa có ảnh (nội dung, không phải nút).
  const ALLOW = ['utils/shop.js'];
  test("không còn `icon: '<emoji>'` hay `label: '<emoji> …'`", () => {
    const hits = [];
    for (const f of files.filter((x) => !ALLOW.includes(rel(x)))) {
      const s = fs.readFileSync(f, 'utf8');
      for (const m of s.matchAll(/(icon|label):\s*'([^']*)'/g)) if (EMO.test(m[2])) hits.push(`${rel(f)}: ${m[0]}`);
    }
    expect(hits).toEqual([]);
  });
});

describe('tiền một kiểu `60.000đ` (kế hoạch 80)', () => {
  test('không trang nào tự định nghĩa hàm định dạng tiền riêng', () => {
    const hits = files
      .filter((f) => !rel(f).startsWith('utils/') && !rel(f).startsWith('features/competition/'))
      .filter((f) => /const format(Money|Currency|Vnd)\s*=/.test(fs.readFileSync(f, 'utf8')))
      .map(rel);
    expect(hits).toEqual([]);
  });

  test('không còn "₫" hay " đ" tách rời sau số trong mã hiển thị', () => {
    const hits = [];
    for (const f of jsx) {
      const s = stripComments(fs.readFileSync(f, 'utf8'));
      if (/₫/.test(s)) hits.push(`${rel(f)}: ₫`);
      if (/toLocaleString\('vi-VN'\)\} đ/.test(s)) hits.push(`${rel(f)}: " đ"`);
    }
    expect(hits).toEqual([]);
  });
});

describe('chính tả thống nhất: Huỷ, Hoá, Xoá (kế hoạch 80)', () => {
  test('không còn kiểu bỏ dấu cũ (u-hỏi-y, o-sắc-a) trong chữ hiển thị', () => {
    const hits = [];
    for (const f of files) {
      const s = stripComments(fs.readFileSync(f, 'utf8'));
      const m = s.match(/[HhXx][ủó][ay]/g);
      if (m) hits.push(`${rel(f)}: ${[...new Set(m)].join(',')}`);
    }
    expect(hits).toEqual([]);
  });
});

describe('khách hàng không xoá được; nhân viên chỉ "cho nghỉ việc" (chủ dự án, 2026-12-15)', () => {
  const buttonsOf = (rel) => [...stripComments(fs.readFileSync(path.join(SRC, rel), 'utf8')).matchAll(/<button\b[\s\S]*?<\/button>/g)]
    .map((m) => m[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

  test('khách hàng: không có lời gọi xoá, không có nút "Xoá"', () => {
    const svc = fs.readFileSync(path.join(SRC, 'services/apiServices.js'), 'utf8');
    expect(svc).not.toMatch(/deleteCustomer/);
    expect(buttonsOf('pages/Customers/CustomersPage.jsx').filter((t) => /\bXoá\b/.test(t))).toEqual([]);
  });

  test('nhân viên: nút là "Cho nghỉ việc" (xoá mềm), không ghi "Xoá"', () => {
    const b = buttonsOf('pages/Employees/EmployeesPage.jsx');
    expect(b.some((t) => /Cho nghỉ việc/.test(t))).toBe(true);
    expect(b.filter((t) => /\bXoá\b/.test(t))).toEqual([]);
  });
});

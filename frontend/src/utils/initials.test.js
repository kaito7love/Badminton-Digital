import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { initials } from './initials';

describe('chữ viết tắt tên (kế hoạch 80)', () => {
  test('từ đầu + từ cuối', () => {
    expect(initials('Nguyễn Văn Khách')).toBe('NK');
    expect(initials('  đặng   thị  ánh ')).toBe('ĐÁ');
    expect(initials('Nam')).toBe('N');
    expect(initials('')).toBe('?');
    expect(initials(null)).toBe('?');
  });

  test('header và trang tài khoản dùng chung một hàm', () => {
    for (const rel of ['../components/site/siteNav.js', '../pages/Account/AccountPage.jsx']) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), 'utf8');
      expect(src, rel).toMatch(/from '[./]+utils\/initials'|from '\.\.\/\.\.\/utils\/initials'/);
      expect(src, rel).not.toMatch(/const initialsOf\s*=/);
    }
  });
});

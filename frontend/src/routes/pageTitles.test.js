import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { NOT_FOUND_TITLE, PAGE_TITLES, documentTitle, pageTitleFor } from './pageTitles';

// Đọc mọi `path="..."` khai báo trong hai file route: thêm trang mới mà quên tiêu đề tab thì test này đỏ.
const read = (rel) => fs.readFileSync(path.resolve(__dirname, rel), 'utf8');
const declaredPaths = [read('./AppRoutes.jsx'), read('../features/competition/routes.jsx')]
  .flatMap((src) => [...src.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))
  .filter((p) => p !== '*');

describe('tiêu đề tab theo trang (kế hoạch 80)', () => {
  test('đọc được danh sách route (chặn test rỗng vô nghĩa)', () => {
    expect(declaredPaths.length).toBeGreaterThan(50);
  });

  test('mọi route đã khai báo đều có tiêu đề riêng', () => {
    const missing = declaredPaths.filter((p) => !PAGE_TITLES[p]);
    expect(missing).toEqual([]);
  });

  test('khớp đường dẫn có tham số, đường dẫn cụ thể thắng tham số', () => {
    expect(pageTitleFor('/shop/12')).toBe('Sản phẩm');
    expect(pageTitleFor('/courts/layout')).toBe('Sơ đồ mặt bằng');
    expect(pageTitleFor('/competition/tournaments/new')).toBe('Tạo giải đấu');
    expect(pageTitleFor('/competition/tournaments/abc')).toBe('Giải đấu');
    expect(pageTitleFor('/competition/tournaments/abc/board')).toBe('Bảng điểm giải');
    expect(pageTitleFor('/dat-san/')).toBe('Đặt sân');
    expect(pageTitleFor('/')).toBe('Đặt sân cầu lông');
  });

  test('đường dẫn lạ → tiêu đề 404', () => {
    expect(pageTitleFor('/khong-ton-tai')).toBe(NOT_FOUND_TITLE);
    expect(pageTitleFor('/courts/abc')).toBe(NOT_FOUND_TITLE);
  });

  test('ghép tên site', () => {
    expect(documentTitle('Đặt sân')).toBe('Đặt sân · Badminton Digital');
    expect(documentTitle('')).toBe('Badminton Digital');
  });

  test('các tiêu đề khác nhau giữa các khu chính (mở nhiều tab phân biệt được)', () => {
    const main = ['/', '/dat-san', '/shop', '/courts', '/bookings', '/dashboard', '/retail', '/thi-dau'].map(pageTitleFor);
    expect(new Set(main).size).toBe(main.length);
  });
});

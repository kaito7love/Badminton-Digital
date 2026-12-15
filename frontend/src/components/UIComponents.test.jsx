import React from 'react';
import { describe, test, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Modal } from './UIComponents';

// Kế hoạch 79 đợt 2: hộp thoại quản trị phải đọc được bằng trình đọc màn hình.
// Esc, giữ tiêu điểm và khoá cuộn được kiểm bằng Chrome thật (báo cáo kết quả 79).
describe('Modal', () => {
  test('đóng thì không vẽ gì', () => {
    expect(renderToStaticMarkup(<Modal isOpen={false} title="X" onClose={() => {}}>nội dung</Modal>)).toBe('');
  });

  test('role dialog, aria-modal, tiêu đề được gắn nhãn, nút đóng có tên', () => {
    const html = renderToStaticMarkup(<Modal isOpen title="Thêm sân" onClose={() => {}}><input aria-label="Tên" /></Modal>);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    const id = /aria-labelledby="([^"]+)"/.exec(html)[1];
    expect(html).toContain(`id="${id}"`);
    expect(html).toMatch(new RegExp(`<h3 id="${id}"[^>]*>Thêm sân</h3>`));
    expect(html).toMatch(/<button[^>]*aria-label="Đóng"/);
    expect(html).toMatch(/<button[^>]*h-11 w-11/); // vùng bấm 44×44
  });

  test('busy thì nút đóng bị khoá', () => {
    const html = renderToStaticMarkup(<Modal isOpen busy title="X" onClose={() => {}}>…</Modal>);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Đóng"|<button[^>]*aria-label="Đóng"[^>]*disabled/);
  });
});

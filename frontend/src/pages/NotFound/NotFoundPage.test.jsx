import React from 'react';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { NotFoundView } from './NotFoundPage';

const render = (props) =>
  renderToStaticMarkup(
    <StaticRouter location="/x">
      <NotFoundView {...props} />
    </StaticRouter>
  );

describe('trang 404 (kế hoạch 80)', () => {
  test('khách: nói rõ không tìm thấy, ghi lại đường dẫn, có lối về trang chủ và đặt sân', () => {
    const html = render({ pathname: '/khong-ton-tai' });
    expect(html).toMatch(/<h1[^>]*>Không tìm thấy trang<\/h1>/);
    expect(html).toMatch(/\/khong-ton-tai/);
    expect(html).toMatch(/href="\/"[^>]*>Về trang chủ/);
    expect(html).toMatch(/href="\/dat-san"[^>]*>Đặt sân/);
  });

  test('nhân viên: nút về bàn làm việc của vai, không mời đặt sân', () => {
    const html = render({ pathname: '/courts/abc', staff: true, homePath: '/courts' });
    expect(html).toMatch(/href="\/courts"[^>]*>Về bàn làm việc/);
    expect(html).not.toMatch(/Đặt sân/);
  });

  test('đường dẫn lạ có ký tự HTML được thoát, không chèn được thẻ', () => {
    const html = render({ pathname: '/<img src=x>' });
    expect(html).not.toMatch(/<img/);
  });
});

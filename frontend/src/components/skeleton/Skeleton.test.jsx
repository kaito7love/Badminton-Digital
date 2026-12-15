import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminPageSkeleton, Bone, FullPageSkeleton, SkeletonRegion, SkeletonTableRows } from './Skeleton';

const visibleText = (html) => html.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '').trim();

describe('khung xương lúc tải (kế hoạch 80)', () => {
  test('trình đọc màn hình nghe đúng một câu "Đang tải …", khối xương bị ẩn', () => {
    const html = renderToStaticMarkup(<AdminPageSkeleton variant="dashboard" label="Đang tải tổng quan…" />);
    expect(html).toMatch(/role="status"/);
    expect(html).toMatch(/aria-busy="true"/);
    expect(html).toMatch(/<span class="sr-only">Đang tải tổng quan…<\/span>/);
    expect(visibleText(html)).toBe('');
    expect((html.match(/aria-hidden="true"/g) || []).length).toBeGreaterThan(5);
  });

  test.each(['dashboard', 'cards', 'table', 'list', 'form', 'report', 'pos', 'block'])('kiểu %s vẽ được, không có chữ hiển thị', (variant) => {
    const html = renderToStaticMarkup(<AdminPageSkeleton variant={variant} />);
    expect(html).toMatch(/data-skeleton/);
    expect(visibleText(html)).toBe('');
  });

  test('tôn trọng "giảm chuyển động": chỉ nhấp nháy khi máy cho phép', () => {
    const html = renderToStaticMarkup(<Bone className="h-4" />);
    expect(html).toMatch(/motion-safe:animate-pulse/);
    expect(html).not.toMatch(/ animate-pulse/);
  });

  test('Trang chủ luôn tối: tone="dark" không phụ thuộc lớp dark của <html>', () => {
    const html = renderToStaticMarkup(<Bone tone="dark" />);
    expect(html).toMatch(/bg-white\/10/);
    expect(html).not.toMatch(/bg-slate-200/);
  });

  test('cả màn hình: nền đúng màu theo giao diện, không chớp trắng ở chế độ tối', () => {
    const html = renderToStaticMarkup(<FullPageSkeleton />);
    expect(html).toMatch(/dark:bg-\[#030508\]/);
    expect(html).toMatch(/Đang tải trang…/);
  });

  test('hàng xương trong bảng giữ đúng số cột', () => {
    const html = renderToStaticMarkup(<table><tbody><SkeletonTableRows rows={2} cols={8} /></tbody></table>);
    expect((html.match(/<td/g) || []).length).toBe(16);
  });

  test('vỏ SkeletonRegion nhận class', () => {
    expect(renderToStaticMarkup(<SkeletonRegion className="mt-4"><i /></SkeletonRegion>)).toMatch(/class="mt-4"/);
  });
});

describe('không còn dòng "⏳ Đang tải…" trơ trọi (kế hoạch 80)', () => {
  test('mã giao diện không còn chữ tải kèm ⏳ / ⚡', () => {
    const root = path.resolve(__dirname, '../..');
    const hits = [];
    const walk = (d) => {
      for (const n of fs.readdirSync(d)) {
        const p = path.join(d, n);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (/\.jsx$/.test(n) && !/\.test\./.test(n) && /[⏳⚡]\s*Đang (tải|kết nối)/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p));
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});

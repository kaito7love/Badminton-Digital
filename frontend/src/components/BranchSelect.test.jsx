import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BranchSelect, BranchSwitcherPill, MobileBranchBar, BRANCH_SELECT_LABEL } from './BranchSelect';

// Kế hoạch 71 · E1: admin dùng điện thoại phải đổi được chi nhánh (trước đây ô chọn chỉ có ở ≥ 768 px).
const BRANCHES = [
  { id: 1, name: 'Chi nhánh chính' },
  { id: 2, name: 'Chi nhánh Quận 3' },
];
const noop = () => {};

describe('BranchSelect', () => {
  test('có tên truy cập, đủ chi nhánh, chọn đúng chi nhánh đang xem', () => {
    const html = renderToStaticMarkup(<BranchSelect branches={BRANCHES} value={2} onSelect={noop} />);
    expect(html).toContain(`aria-label="${BRANCH_SELECT_LABEL}"`);
    expect(html.match(/<option/g)).toHaveLength(2);
    expect(html).toMatch(/<option value="2"[^>]*selected=""[^>]*>Chi nhánh Quận 3<\/option>/);
    expect(html).not.toMatch(/<option value="1"[^>]*selected/);
  });

  test('đổi lựa chọn thì gọi onSelect với id dạng số', () => {
    const calls = [];
    const el = BranchSelect({ branches: BRANCHES, value: 1, onSelect: (id) => calls.push(id) });
    el.props.onChange({ target: { value: '2' } });
    expect(calls).toEqual([2]);
  });
});

describe('MobileBranchBar (điện thoại)', () => {
  test('chỉ hiện dưới 768 px, có ô chọn chi nhánh', () => {
    const html = renderToStaticMarkup(<MobileBranchBar branches={BRANCHES} value={1} onSelect={noop} />);
    expect(html).toContain('data-testid="mobile-branch-bar"');
    expect(html).toMatch(/class="md:hidden /);
    expect(html).toContain(`aria-label="${BRANCH_SELECT_LABEL}"`);
    // Đủ cả hai nửa sáng / tối.
    expect(html).toContain('bg-sky-50/95');
    expect(html).toContain('dark:bg-slate-950/95');
  });

  test('chưa tải được danh sách chi nhánh thì không vẽ gì', () => {
    expect(renderToStaticMarkup(<MobileBranchBar branches={[]} value={null} onSelect={noop} />)).toBe('');
    expect(renderToStaticMarkup(<MobileBranchBar branches={undefined} value={null} onSelect={noop} />)).toBe('');
  });
});

describe('BranchSwitcherPill (desktop)', () => {
  test('cùng ô chọn, có tên truy cập', () => {
    const html = renderToStaticMarkup(<BranchSwitcherPill branches={BRANCHES} value={1} onSelect={noop} />);
    expect(html).toContain(`aria-label="${BRANCH_SELECT_LABEL}"`);
    expect(renderToStaticMarkup(<BranchSwitcherPill branches={[]} value={1} onSelect={noop} />)).toBe('');
  });
});

describe('SidebarLayout dùng thanh điện thoại', () => {
  // SidebarLayout cần cả chục context nên không render ở đây; khoá phần nối dây bằng đọc mã nguồn.
  const src = fs.readFileSync(path.resolve(__dirname, '../layouts/SidebarLayout.jsx'), 'utf8');

  test('MobileBranchBar chỉ cho admin (canSwitchBranch) và nằm ngoài <main> tự cuộn', () => {
    const bar = src.indexOf('<MobileBranchBar');
    const main = src.indexOf('<main ');
    expect(bar).toBeGreaterThan(0);
    expect(bar).toBeLessThan(main);
    expect(src.slice(src.lastIndexOf('{canSwitchBranch', bar), bar)).toContain('canSwitchBranch');
  });

  test('không còn <select> chi nhánh viết tay trong layout', () => {
    expect(src).not.toMatch(/<select/);
  });
});

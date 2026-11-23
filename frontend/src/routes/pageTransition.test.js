// Kế hoạch 66 — bỏ màn hình trắng khi chuyển trang: các phần thuần của lớp A (bộ đếm tải trang), B (theme-init.js)
// và D (tải trước trang khách).
import { describe, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createPageLoadStore, PROGRESS_DELAY_MS } from './pageLoadStore';
import { customerPrefetchKeys } from './customerPrefetch';
import { connectionSaysSkip } from './adminPrefetch';

describe('pageLoadStore', () => {
  test('đếm lên khi bắt đầu tải, về 0 khi xong, báo cho người nghe mỗi lần đổi', async () => {
    const store = createPageLoadStore();
    const seen = [];
    store.subscribe(() => seen.push(store.getPending()));
    let resolve;
    const p = store.track(new Promise((r) => { resolve = r; }));
    expect(store.getPending()).toBe(1);
    resolve('mod');
    await expect(p).resolves.toBe('mod');
    expect(store.getPending()).toBe(0);
    expect(seen).toEqual([1, 0]);
  });
  test('tải lỗi vẫn trừ bộ đếm và vẫn ném lỗi cho React.lazy', async () => {
    const store = createPageLoadStore();
    const err = new Error('chunk 404');
    await expect(store.track(Promise.reject(err))).rejects.toBe(err);
    expect(store.getPending()).toBe(0);
  });
  test('nhiều trang tải song song: chỉ về 0 khi tất cả xong', async () => {
    const store = createPageLoadStore();
    let r1; let r2;
    const a = store.track(new Promise((r) => { r1 = r; }));
    const b = store.track(new Promise((r) => { r2 = r; }));
    expect(store.getPending()).toBe(2);
    r1(); await a;
    expect(store.getPending()).toBe(1);
    r2(); await b;
    expect(store.getPending()).toBe(0);
  });
  test('huỷ đăng ký thì không còn nhận tin', async () => {
    const store = createPageLoadStore();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    off();
    await store.track(Promise.resolve());
    expect(fn).not.toHaveBeenCalled();
  });
  test('ngưỡng hiện thanh tiến trình đủ nhỏ để thấy, đủ lớn để mạng nhanh không nhấp nháy', () => {
    expect(PROGRESS_DELAY_MS).toBeGreaterThanOrEqual(80);
    expect(PROGRESS_DELAY_MS).toBeLessThanOrEqual(200);
  });
});

describe('customerPrefetchKeys', () => {
  test('khách vãng lai / nhân viên: 4 trang công khai', () => {
    expect(customerPrefetchKeys({})).toEqual(['booking', 'shop', 'hub', 'cart']);
    expect(customerPrefetchKeys({ role: 'employee' })).toEqual(['booking', 'shop', 'hub', 'cart']);
  });
  test('khách đã đăng nhập: thêm Lịch của tôi + Tài khoản', () => {
    expect(customerPrefetchKeys({ role: 'customer' })).toEqual(['booking', 'shop', 'hub', 'cart', 'myBookings', 'account']);
  });
  test('tính năng thi đấu tắt: không tải trang thi đấu', () => {
    expect(customerPrefetchKeys({ competitionOn: false })).not.toContain('hub');
  });
  test('Data Saver / mạng 2G thì bỏ qua tải trước', () => {
    expect(connectionSaysSkip(null)).toBe(false);
    expect(connectionSaysSkip({ saveData: true })).toBe(true);
    expect(connectionSaysSkip({ effectiveType: '2g' })).toBe(true);
    expect(connectionSaysSkip({ effectiveType: '4g' })).toBe(false);
  });
});

describe('public/theme-init.js (chạy trước React)', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../public/theme-init.js'), 'utf8');
  const run = (storage) => {
    const classes = new Set();
    const documentElement = { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
    const window = { localStorage: storage };
    new Function('window', 'document', src)(window, { documentElement });
    return classes.has('dark');
  };
  test('mặc định (chưa chọn gì) là tối — khớp ThemeContext', () => {
    expect(run({ getItem: () => null })).toBe(true);
  });
  test('đã chọn sáng thì không gắn dark', () => {
    expect(run({ getItem: () => 'light' })).toBe(false);
  });
  test('đã chọn tối', () => {
    expect(run({ getItem: () => 'dark' })).toBe(true);
  });
  test('localStorage bị chặn (ném lỗi) vẫn chạy, giữ tối', () => {
    expect(run({ getItem: () => { throw new Error('SecurityError'); } })).toBe(true);
  });
  test('index.html nạp theme-init.js trong <head>, trước script của app', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('<script src="/theme-init.js"></script>');
    expect(html.indexOf('/theme-init.js')).toBeLessThan(html.indexOf('/src/main.jsx'));
    expect(html).toMatch(/<body class="[^"]*dark:bg-\[#030508\]/);
  });
});

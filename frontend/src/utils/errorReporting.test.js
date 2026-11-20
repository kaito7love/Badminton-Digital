import { describe, expect, test } from 'vitest';
import { initErrorReporting, isErrorReportingEnabled, isIgnorableError, maskText, reportRenderError, scrubFrontendEvent, stripQuery } from './errorReporting';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.abcdefghijklmnop';

describe('errorReporting: tắt mặc định', () => {
  test('không có DSN → không bật, không ném lỗi, reportRenderError là no-op', async () => {
    expect(await initErrorReporting({})).toBe(false);
    expect(await initErrorReporting({ VITE_SENTRY_DSN: '   ' })).toBe(false);
    expect(isErrorReportingEnabled()).toBe(false);
    expect(() => reportRenderError(new Error('x'), { componentStack: 'at A' })).not.toThrow();
  });
});

describe('errorReporting: lọc dữ liệu cá nhân', () => {
  test('maskText che email, SĐT, token', () => {
    expect(maskText('a nam@x.com b 0903333333 c')).toBe('a [email] b [sdt] c');
    expect(maskText(`t ${JWT}`)).toBe('t [token]');
    expect(maskText('Bearer abcdef1234567890xyz')).toBe('Bearer [token]');
    expect(maskText(5)).toBe(5);
  });

  test('stripQuery bỏ query và hash', () => {
    expect(stripQuery('https://shop.test/reset-password?token=abc#x')).toBe('https://shop.test/reset-password');
    expect(stripQuery(undefined)).toBeUndefined();
  });

  test('sự kiện bẩn → không còn email/SĐT/token/query/header/breadcrumb/tên máy; giữ loại lỗi, stack, trang, id', () => {
    const dirty = {
      message: 'lỗi nam@x.com',
      server_name: 'MAY',
      exception: { values: [{ type: 'TypeError', value: 'không đọc được 0903333333', stacktrace: { frames: [{ filename: 'app.js' }] } }] },
      request: { url: 'https://shop.test/thanh-toan/vnpay?vnp_SecureHash=abc&token=zzz', headers: { 'User-Agent': 'x', Cookie: 'sid=1' }, cookies: { a: 1 } },
      user: { id: 9, email: 'nam@x.com', ip_address: '1.2.3.4' },
      breadcrumbs: [{ category: 'ui.click', message: 'button.nam@x.com' }],
      extra: { note: 'sdt 0903333333', obj: { a: 1 } },
      contexts: { browser: { name: 'Chrome' }, device: { model: 'PC-NAM' }, os: { name: 'Windows' } }
    };
    const out = scrubFrontendEvent(dirty);
    const text = JSON.stringify(out);
    for (const leak of ['nam@x.com', '0903333333', 'vnp_SecureHash', 'zzz', 'sid=1', '1.2.3.4', 'MAY', 'PC-NAM', 'Windows', 'ui.click']) expect(text).not.toContain(leak);
    expect(out.exception.values[0]).toMatchObject({ type: 'TypeError', value: 'không đọc được [sdt]' });
    expect(out.exception.values[0].stacktrace.frames[0].filename).toBe('app.js');
    expect(out.request).toEqual({ url: 'https://shop.test/thanh-toan/vnpay' });
    expect(out.user).toEqual({ id: '9' });
    expect(out.contexts.browser.name).toBe('Chrome');
    expect(out.extra).toEqual({ note: 'sdt [sdt]', obj: '[bỏ]' });
    expect(dirty.request.headers.Cookie).toBe('sid=1'); // không sửa bản gốc
  });

  test('chịu được sự kiện rỗng/null; user không có id bị bỏ', () => {
    expect(scrubFrontendEvent(null)).toBeNull();
    expect(scrubFrontendEvent({}).user).toBeUndefined();
    expect(scrubFrontendEvent({ user: { email: 'a@b.co' } }).user).toBeUndefined();
  });
});

describe('errorReporting: lỗi không đáng báo', () => {
  test.each([
    [Object.assign(new Error('x'), { name: 'ChunkLoadError' }), true],
    [new Error('Failed to fetch dynamically imported module: /assets/x.js'), true],
    [new Error('Loading chunk 12 failed.'), true],
    [new Error('ResizeObserver loop completed with undelivered notifications.'), true],
    [new Error('Script error.'), true],
    [new Error('Cannot read properties of undefined'), false],
    [undefined, false]
  ])('%s → %s', (error, expected) => expect(isIgnorableError(error)).toBe(expected));
});

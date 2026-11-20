const { maskText, stripQuery, scrubEvent, scrubBreadcrumb } = require('../src/utils/sentryScrub');

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.abcdefghijklmnop';

describe('sentryScrub: maskText', () => {
  test.each([
    ['Duplicate entry \'nam.nguyen@gmail.com\' for key', "Duplicate entry '[email]' for key"],
    ['gọi 0903333333 hoặc +84903333333', 'gọi [sdt] hoặc [sdt]'],
    [`token ${JWT} hết hạn`, 'token [token] hết hạn'],
    ['Authorization: Bearer abcdef1234567890xyz', 'Authorization: Bearer [token]'],
    ['hash 3f2a9c1d4e5b6a7f8091a2b3c4d5e6f70123456789abcdef0123456789abcdef lộ', 'hash [secret] lộ'],
    ['Không tìm thấy hoá đơn BD-1-00000056', 'Không tìm thấy hoá đơn BD-1-00000056']
  ])('%s', (input, expected) => expect(maskText(input)).toBe(expected));

  test('giá trị không phải chuỗi đi qua nguyên vẹn', () => {
    expect(maskText(42)).toBe(42);
    expect(maskText(undefined)).toBeUndefined();
    expect(maskText(null)).toBeNull();
  });
});

describe('sentryScrub: stripQuery', () => {
  test('bỏ query và fragment', () => {
    expect(stripQuery('/api/v1/realtime/stream?token=eyJ.secret&x=1#top')).toBe('/api/v1/realtime/stream');
    expect(stripQuery('https://a.test/p?q=1')).toBe('https://a.test/p');
    expect(stripQuery(undefined)).toBeUndefined();
  });
});

describe('sentryScrub: scrubEvent', () => {
  const dirty = () => ({
    message: 'lỗi với nam@x.com',
    server_name: 'MAY-CUA-NAM',
    exception: { values: [{ type: 'Error', value: 'Không gửi được cho 0903333333', stacktrace: { frames: [{ filename: 'a.js' }] } }] },
    request: {
      method: 'POST',
      url: 'https://shop.test/api/v1/auth/login?token=abc',
      headers: { authorization: `Bearer ${JWT}`, cookie: 'sid=1', 'user-agent': 'x' },
      cookies: { sid: '1' },
      data: { identifier: '0903333333', password: 'Matkhau-Rat-Bi-Mat' },
      query_string: 'token=abc',
      env: { REMOTE_ADDR: '1.2.3.4' }
    },
    user: { id: 7, email: 'nam@x.com', ip_address: '1.2.3.4', username: 'nam' },
    breadcrumbs: [
      { category: 'http', message: 'GET nam@x.com', data: { url: '/api/v1/x?token=abc', method: 'GET', status_code: 200, body: 'bí mật', request_body_size: 5 } }
    ],
    extra: { note: 'sdt 0903333333', blob: { password: 'p' } },
    contexts: { runtime: { name: 'node' }, device: { name: 'MAY-CUA-NAM' }, os: { name: 'Windows' }, culture: { locale: 'vi' } },
    tags: { requestId: 'req-1' }
  });

  test('loại hết dữ liệu cá nhân và bí mật', () => {
    const text = JSON.stringify(scrubEvent(dirty()));
    for (const leak of ['nam@x.com', '0903333333', 'Matkhau-Rat-Bi-Mat', 'abc', JWT, 'sid=1', '1.2.3.4', 'MAY-CUA-NAM', 'bí mật', 'Windows', 'username']) {
      expect(text).not.toContain(leak);
    }
  });

  test('giữ thứ cần để sửa lỗi: loại lỗi, stack, route (không query), id số, tag requestId, runtime', () => {
    const out = scrubEvent(dirty());
    expect(out.exception.values[0]).toMatchObject({ type: 'Error', value: 'Không gửi được cho [sdt]' });
    expect(out.exception.values[0].stacktrace.frames[0].filename).toBe('a.js');
    expect(out.request).toEqual({ method: 'POST', url: 'https://shop.test/api/v1/auth/login' });
    expect(out.user).toEqual({ id: '7' });
    expect(out.tags.requestId).toBe('req-1');
    expect(out.contexts.runtime.name).toBe('node');
    expect(out.breadcrumbs[0].data).toEqual({ url: '/api/v1/x', method: 'GET', status_code: 200 });
  });

  test('extra: chuỗi được che, giá trị khác bị bỏ', () => {
    const out = scrubEvent(dirty());
    expect(out.extra).toEqual({ note: 'sdt [sdt]', blob: '[bỏ]' });
  });

  test('user không có id → bỏ hẳn; sự kiện rỗng chịu được; breadcrumbs dạng { values }', () => {
    const e = dirty();
    e.user = { email: 'a@b.co' };
    expect(scrubEvent(e).user).toBeUndefined();
    expect(scrubEvent({})).toEqual({ message: undefined, exception: undefined });
    expect(scrubEvent(null)).toBeNull();
    const wrapped = scrubEvent({ breadcrumbs: { values: [{ message: 'a@b.co' }] } });
    expect(wrapped.breadcrumbs.values[0].message).toBe('[email]');
  });

  test('không sửa đối tượng gốc (an toàn khi SDK còn dùng lại)', () => {
    const original = dirty();
    scrubEvent(original);
    expect(original.request.data.password).toBe('Matkhau-Rat-Bi-Mat');
  });
});

describe('sentryScrub: scrubBreadcrumb', () => {
  test('breadcrumb rỗng/null chịu được', () => {
    expect(scrubBreadcrumb(null)).toBeNull();
    expect(scrubBreadcrumb({ message: 'ok' })).toEqual({ message: 'ok' });
  });
});

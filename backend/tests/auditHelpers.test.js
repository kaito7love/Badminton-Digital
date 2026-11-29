// Kế hoạch 44 — hàm thuần của nhật ký kiểm toán. Không cần DB.
const { maskIdentifier, createThrottle, csvCell, csvRow } = require('../src/utils/auditHelpers');
const { runWithRequest, getRequestContext } = require('../src/utils/requestContext');

describe('maskIdentifier', () => {
  test.each([
    ['0903333333', '090***333'],
    ['+84 903 333 333', '+84***333'],
    ['ten.dai@example.com', 't***@example.com'],
    ['', '***'],
    [null, '***'],
    ['abc', '***']
  ])('%p → %p', (input, out) => expect(maskIdentifier(input)).toBe(out));

  test('không để lộ phần giữa của số/email', () => {
    expect(maskIdentifier('0903333333')).not.toContain('3333');
    expect(maskIdentifier('nguyenvana@gmail.com')).not.toContain('nguyenvana');
  });
});

describe('createThrottle', () => {
  test('cùng khoá trong cửa sổ chỉ qua một lần; hết cửa sổ qua lại', () => {
    const allow = createThrottle({ windowMs: 60000 });
    expect(allow('a|1.1.1.1', 0)).toBe(true);
    expect(allow('a|1.1.1.1', 59999)).toBe(false);
    expect(allow('a|1.1.1.1', 60000)).toBe(true);
  });
  test('khoá khác nhau không chặn nhau', () => {
    const allow = createThrottle({ windowMs: 60000 });
    expect(allow('a|1.1.1.1', 0)).toBe(true);
    expect(allow('b|1.1.1.1', 1)).toBe(true);
    expect(allow('a|2.2.2.2', 2)).toBe(true);
  });
  test('100 lần sai liên tiếp cùng khoá → đúng 1 dòng', () => {
    const allow = createThrottle({ windowMs: 60000 });
    let passed = 0;
    for (let i = 0; i < 100; i += 1) if (allow('x|ip', 1000 + i)) passed += 1;
    expect(passed).toBe(1);
  });
  test('không phình bộ nhớ quá trần', () => {
    const allow = createThrottle({ windowMs: 60000, max: 50 });
    for (let i = 0; i < 500; i += 1) expect(allow(`k${i}`, i)).toBe(true);
  });
});

describe('csvCell — chống CSV injection', () => {
  test.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`],
    ['+cmd', "'+cmd"],
    ['-1+1', "'-1+1"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\tTab', "'\tTab"]
  ])('ô bắt đầu bằng ký tự công thức %p được vô hiệu', (input, out) => expect(csvCell(input)).toBe(out));

  test('ô thường giữ nguyên; có dấu phẩy/ngoặc kép/xuống dòng thì bọc ngoặc kép', () => {
    expect(csvCell('Sân số 1')).toBe('Sân số 1');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('nói "xin chào"')).toBe('"nói ""xin chào"""');
    expect(csvCell('dòng 1\ndòng 2')).toBe('"dòng 1\ndòng 2"');
  });
  test('null/undefined → rỗng; object → JSON', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });
  test('csvRow nối bằng dấu phẩy', () => {
    expect(csvRow([1, 'a', null, 'b,c'])).toBe('1,a,,"b,c"');
  });
});

describe('requestContext (AsyncLocalStorage)', () => {
  const fakeReq = (ip, ua) => ({ ip, get: (h) => (h.toLowerCase() === 'user-agent' ? ua : undefined) });

  test('ngoài request: rỗng', () => {
    expect(getRequestContext()).toEqual({ requestId: null, ip: null, userAgent: null });
  });
  test('trong request: có IP/UA và đi theo chuỗi await', async () => {
    await runWithRequest(fakeReq('10.0.0.5', 'Mozilla/5.0 Test'), async () => {
      await new Promise((r) => setTimeout(r, 5));
      expect(getRequestContext()).toEqual({ requestId: null, ip: '10.0.0.5', userAgent: 'Mozilla/5.0 Test' });
    });
  });
  test('hai request song song không lẫn nhau', async () => {
    const seen = [];
    await Promise.all([
      runWithRequest(fakeReq('1.1.1.1', 'A'), async () => { await new Promise((r) => setTimeout(r, 10)); seen.push(getRequestContext().ip); }),
      runWithRequest(fakeReq('2.2.2.2', 'B'), async () => { seen.push(getRequestContext().ip); })
    ]);
    expect(seen.sort()).toEqual(['1.1.1.1', '2.2.2.2']);
  });
  test('IPv4 ánh xạ trong IPv6 được rút về IPv4; IPv6 thật giữ nguyên', () => {
    runWithRequest(fakeReq('::ffff:10.1.2.3', 'x'), () => expect(getRequestContext().ip).toBe('10.1.2.3'));
    runWithRequest(fakeReq('2001:db8::1', 'x'), () => expect(getRequestContext().ip).toBe('2001:db8::1'));
    runWithRequest(fakeReq('::1', 'x'), () => expect(getRequestContext().ip).toBe('::1'));
  });
  test('cắt user-agent > 255 ký tự và IP > 45', () => {
    runWithRequest(fakeReq('x'.repeat(80), 'u'.repeat(400)), () => {
      const ctx = getRequestContext();
      expect(ctx.userAgent).toHaveLength(255);
      expect(ctx.ip).toHaveLength(45);
    });
  });
});

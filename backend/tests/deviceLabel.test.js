const { describeDevice, maskIp } = require('../src/utils/deviceLabel');

describe('describeDevice', () => {
  test.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36', 'Chrome · Windows'],
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0', 'Edge · Windows'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1', 'Safari · iOS'],
    ['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'Chrome · Android'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0', 'Firefox · Linux']
  ])('%s', (ua, expected) => expect(describeDevice(ua)).toBe(expected));

  test('rỗng hoặc lạ → nhãn mặc định, không ném lỗi', () => {
    expect(describeDevice(null)).toBe('Thiết bị không rõ');
    expect(describeDevice('curl/8.0')).toBe('Thiết bị không rõ');
  });
});

describe('maskIp', () => {
  test('IPv4, IPv4 dạng ánh xạ IPv6 và IPv6', () => {
    expect(maskIp('203.0.113.45')).toBe('203.0.*.*');
    expect(maskIp('::ffff:127.0.0.1')).toBe('127.0.*.*');
    expect(maskIp('2001:db8:85a3::8a2e')).toBe('2001:db8:*');
    expect(maskIp('::1')).toBe('::1');
  });
  test('rỗng/lạ → null', () => {
    expect(maskIp(null)).toBeNull();
    expect(maskIp('khong-phai-ip')).toBeNull();
  });
});

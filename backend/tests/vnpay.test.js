const { buildPaymentUrl, verifySignature, sign, canonicalQuery, formatVnpayDate, buildTxnRef, invoiceNoFromTxnRef, amountFromVnpay, isSuccessful } = require('../src/utils/vnpay');
const { getVnpayConfig, isVnpayEnabled } = require('../src/utils/paymentConfig');

const SECRET = 'SECRETSECRETSECRETSECRETSECRET12';
const CONFIG = { tmnCode: 'TESTCODE', hashSecret: SECRET, url: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html', returnUrl: 'https://shop.test/thanh-toan/vnpay' };

// Vector tính ĐỘC LẬP bằng Python (hmac + urllib.parse.quote), không dùng chính hàm đang test.
const VECTOR = {
  vnp_Amount: '15000000', vnp_BankCode: 'NCB', vnp_OrderInfo: 'Thanh toan hoa don BD-1-0001', vnp_ResponseCode: '00',
  vnp_TmnCode: 'TESTCODE', vnp_TransactionNo: '14123456', vnp_TransactionStatus: '00', vnp_TxnRef: 'BD-1-0001-ABC'
};
const VECTOR_HASH = '8872a4b25637980ac75d6bb197b4567b62bcb2c505751d169d5871ca7a35f987fcaaf749414b9e2133fd308128ccaa68e1e652e195fc3ff1d204b0e78126a30e';

describe('vnpay: chữ ký', () => {
  test('khớp vector tính độc lập', () => {
    expect(canonicalQuery(VECTOR)).toBe('vnp_Amount=15000000&vnp_BankCode=NCB&vnp_OrderInfo=Thanh+toan+hoa+don+BD-1-0001&vnp_ResponseCode=00&vnp_TmnCode=TESTCODE&vnp_TransactionNo=14123456&vnp_TransactionStatus=00&vnp_TxnRef=BD-1-0001-ABC');
    expect(sign(VECTOR, SECRET)).toBe(VECTOR_HASH);
  });

  test('verifySignature: đúng → true; sai một ký tự / sai khoá / sửa số tiền / thiếu → false', () => {
    const good = { ...VECTOR, vnp_SecureHash: VECTOR_HASH, vnp_SecureHashType: 'HmacSHA512' };
    expect(verifySignature(good, SECRET)).toBe(true);
    expect(verifySignature({ ...good, vnp_SecureHash: VECTOR_HASH.toUpperCase() }, SECRET)).toBe(true); // hex không phân biệt hoa/thường
    expect(verifySignature({ ...good, vnp_SecureHash: `${VECTOR_HASH.slice(0, -1)}0` }, SECRET)).toBe(false);
    expect(verifySignature(good, 'KHOAKHACKHOAKHACKHOAKHACKHOAKHAC')).toBe(false);
    expect(verifySignature({ ...good, vnp_Amount: '100' }, SECRET)).toBe(false);
    expect(verifySignature({ ...good, vnp_TxnRef: 'BD-1-0002-ABC' }, SECRET)).toBe(false);
    expect(verifySignature(VECTOR, SECRET)).toBe(false);
    expect(verifySignature({ ...good, vnp_SecureHash: 'abc' }, SECRET)).toBe(false);
    expect(verifySignature({ ...good, vnp_SecureHash: ['a', 'b'] }, SECRET)).toBe(false);
    expect(verifySignature(good, '')).toBe(false);
    expect(verifySignature(null, SECRET)).toBe(false);
  });

  test('tham số rỗng không tính vào chữ ký; vnp_SecureHashType không tính', () => {
    const withEmpty = { ...VECTOR, vnp_CardType: '', vnp_SecureHashType: 'HmacSHA512', vnp_SecureHash: VECTOR_HASH };
    expect(verifySignature(withEmpty, SECRET)).toBe(true);
  });
});

describe('vnpay: URL thanh toán', () => {
  const now = new Date('2026-11-20T03:04:05Z'); // 10:04:05 giờ VN
  const expireAt = new Date('2026-11-20T03:34:05Z');

  test('đủ tham số, số tiền ×100, giờ GMT+7, chữ ký kiểm lại được', () => {
    const url = new URL(buildPaymentUrl({ config: CONFIG, txnRef: 'BD-1-0001-ABC', amount: 150000, orderInfo: 'Thanh toan hoa don BD-1-0001', ipAddr: '1.2.3.4', now, expireAt }));
    expect(`${url.origin}${url.pathname}`).toBe(CONFIG.url);
    const q = Object.fromEntries(url.searchParams);
    expect(q).toMatchObject({
      vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: 'TESTCODE', vnp_Amount: '15000000', vnp_CurrCode: 'VND',
      vnp_TxnRef: 'BD-1-0001-ABC', vnp_ReturnUrl: CONFIG.returnUrl, vnp_IpAddr: '1.2.3.4',
      vnp_CreateDate: '20261120100405', vnp_ExpireDate: '20261120103405', vnp_OrderInfo: 'Thanh toan hoa don BD-1-0001'
    });
    expect(verifySignature(q, SECRET)).toBe(true);
  });

  test('số tiền không hợp lệ → ném lỗi', () => {
    for (const amount of [0, -5, NaN, 'abc']) {
      expect(() => buildPaymentUrl({ config: CONFIG, txnRef: 'X-1', amount, orderInfo: 'x' })).toThrow();
    }
  });

  test('formatVnpayDate qua nửa đêm UTC sang ngày kế (GMT+7)', () => {
    expect(formatVnpayDate(new Date('2026-12-31T18:00:00Z'))).toBe('20270101010000');
  });
});

describe('vnpay: mã tham chiếu và số tiền', () => {
  test('txnRef mỗi lần một mã, đọc ngược ra số hoá đơn', () => {
    const a = buildTxnRef('BD-1-0001', new Date(1000));
    const b = buildTxnRef('BD-1-0001', new Date(2000));
    expect(a).not.toBe(b);
    expect(invoiceNoFromTxnRef(a)).toBe('BD-1-0001');
    expect(invoiceNoFromTxnRef('khongco')).toBeNull();
    expect(invoiceNoFromTxnRef(undefined)).toBeNull();
  });

  test('amountFromVnpay: chia 100; từ chối số lẻ, âm, chữ, rỗng', () => {
    expect(amountFromVnpay('15000000')).toBe(150000);
    for (const bad of ['15000050', '-100', 'abc', '', '0', '99', undefined, '1e5']) expect(amountFromVnpay(bad)).toBeNull();
  });

  test('isSuccessful cần cả hai mã 00', () => {
    expect(isSuccessful({ vnp_ResponseCode: '00', vnp_TransactionStatus: '00' })).toBe(true);
    expect(isSuccessful({ vnp_ResponseCode: '00', vnp_TransactionStatus: '02' })).toBe(false);
    expect(isSuccessful({ vnp_ResponseCode: '24', vnp_TransactionStatus: '02' })).toBe(false);
    expect(isSuccessful({ vnp_ResponseCode: '00' })).toBe(false);
  });
});

describe('paymentConfig: VNPay fail-closed', () => {
  const full = { VNPAY_TMN_CODE: 'T', VNPAY_HASH_SECRET: SECRET, VNPAY_RETURN_URL: 'https://x.test/r' };
  test('đủ biến → bật, URL mặc định là sandbox', () => {
    expect(isVnpayEnabled(full)).toBe(true);
    expect(getVnpayConfig(full).url).toContain('sandbox.vnpayment.vn');
  });
  test.each(['VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET', 'VNPAY_RETURN_URL'])('thiếu %s → tắt', (key) => {
    expect(isVnpayEnabled({ ...full, [key]: '' })).toBe(false);
  });
  test('khoá băm ngắn hơn 32 ký tự → tắt', () => {
    expect(isVnpayEnabled({ ...full, VNPAY_HASH_SECRET: 'ngan' })).toBe(false);
  });
});
